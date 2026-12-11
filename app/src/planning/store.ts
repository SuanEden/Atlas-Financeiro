import Dexie, { type Table } from 'dexie';
import { emptyPlan, mergeImportedPlan, validatePlan, type FinancialPlan } from './model';
import { mergePlanningThreeWay, samePlanContent, verifyPlanningCloudSnapshot, PlanningCloudConflict, type PlanningCloudBaseline, type PlanningCloudPort, type PlanningCloudSnapshot } from './cloud-model';

class PlanningDb extends Dexie {
  documents!:Table<FinancialPlan,string>;
  syncState!:Table<PlanningCloudBaseline,string>;
  constructor(name='atlas-financeiro-personal-planning-v1'){
    super(name);
    this.version(1).stores({documents:'&ownerId'});
    // Upgrade in place: preserve every existing personal plan.
    this.version(2).stores({documents:'&ownerId',syncState:'&ownerId'});
  }
}
const legacyDb=new PlanningDb();
const scopedDbs=new Map<string,PlanningDb>();
export function planningScope(server?:string):string|undefined{
 if(!server?.startsWith('factory-'))return undefined;
 if(!/^factory-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.[a-z0-9.-]+$/.test(server)||server.length>100)throw new Error('Contexto de geração inválido.');
 return server;
}
function planningDb(scope?:string){
 if(scope===undefined)return legacyDb;
 if(planningScope(scope)!==scope)throw new Error('Contexto de geração inválido.');
 let db=scopedDbs.get(scope);if(!db){db=new PlanningDb('atlas-financeiro:planning:'+scope);scopedDbs.set(scope,db);}return db;
}
export async function readPlanning(ownerId:string,scope?:string):Promise<FinancialPlan>{
  const db=planningDb(scope);
  const record=await db.documents.get(ownerId);
  if(!record)return emptyPlan(ownerId);
  validatePlan(record,ownerId);
  return record;
}
/** Receive an existing cloud plan in a pristine generation-scoped browser.
 * Never send data, re-enable a paused sync, or overwrite a local edit. */
export async function receiveInitialPlanning(ownerId:string,cloud:PlanningCloudPort,scope:string,current:()=>boolean=()=>true):Promise<FinancialPlan>{
  if(planningScope(scope)!==scope)throw new Error('Geração inválida.');
  const db=planningDb(scope);
  const pristine=(plan:FinancialPlan,state:PlanningCloudBaseline|undefined)=>plan.revision===0&&samePlanContent(plan,emptyPlan(ownerId))&&(!state||(state.cloudRevision===0&&state.base===null));
  const before=await db.transaction('r',db.documents,db.syncState,async()=>{
    const plan=(await db.documents.get(ownerId))??emptyPlan(ownerId);
    validatePlan(plan,ownerId);
    return {plan,ready:pristine(plan,await db.syncState.get(ownerId))};
  });
  if(!before.ready||!current())return before.plan;
  const remote=await cloud.read();
  verifyPlanningCloudSnapshot(ownerId,remote);
  if(!remote.document||!current())return before.plan;
  const confirmed=remote.document;
  return db.transaction('rw',db.documents,db.syncState,async()=>{
    const plan=(await db.documents.get(ownerId))??emptyPlan(ownerId);
    const state=await db.syncState.get(ownerId);
    validatePlan(plan,ownerId);
    if(!current()||!pristine(plan,state))return plan;
    const next={...confirmed,revision:1};
    validatePlan(next,ownerId);
    await db.documents.put(next);
    await db.syncState.put({ownerId,enabled:state?.enabled??false,cloudRevision:remote.revision,base:confirmed});
    if(!current())throw new Error('A sessão mudou durante a leitura do Planejamento.');
    return next;
  });
}
/** Serialize multi-tab updates through one IndexedDB write transaction. */
export async function mutatePlanning(
  ownerId:string,
  mutate:(previous:FinancialPlan)=>FinancialPlan,
  scope?:string,
):Promise<FinancialPlan>{
  const db=planningDb(scope);
  return db.transaction('rw',db.documents,async()=>{
    const previous=(await db.documents.get(ownerId))??emptyPlan(ownerId);
    validatePlan(previous,ownerId);
    const next=mutate(structuredClone(previous));
    validatePlan(next,ownerId);
    if(next.revision!==previous.revision+1)throw new TypeError('Revisão concorrente ou inválida.');
    await db.documents.put(next);
    return next;
  });
}
/** Import merges records by stable ID, rejecting conflicts (never overwriting local history). */
export async function importPlanning(ownerId:string,raw:string,scope?:string):Promise<FinancialPlan>{
  if(scope!==undefined)throw new Error('Importação exige um pacote vinculado à geração ativa.');
  if(raw.length>1_000_000)throw new TypeError('Arquivo de planejamento muito grande.');
  let parsed:unknown;
  try{parsed=JSON.parse(raw);}catch{throw new TypeError('JSON inválido.');}
  validatePlan(parsed);
  const plan={...parsed,ownerId} as FinancialPlan;
  validatePlan(plan,ownerId);
  return mutatePlanning(ownerId,current=>mergeImportedPlan(current,plan));
}
export function exportPlanning(plan:FinancialPlan):string{
  validatePlan(plan);
  return JSON.stringify(plan,null,2);
}

export async function readPlanningCloudEnabled(ownerId:string,scope?:string):Promise<boolean>{
  const db=planningDb(scope);
  return Boolean((await db.syncState.get(ownerId))?.enabled);
}
export async function setPlanningCloudEnabled(ownerId:string,enabled:boolean,scope?:string):Promise<void>{
  const db=planningDb(scope);
  await db.transaction('rw',db.syncState,async()=>{
    const old=await db.syncState.get(ownerId);
    await db.syncState.put(old?{...old,enabled}:{ownerId,enabled,cloudRevision:0,base:null});
  });
}
async function readSyncSnapshot(ownerId:string,scope?:string):Promise<{local:FinancialPlan;baseline:PlanningCloudBaseline}> {
  const db=planningDb(scope);
  return db.transaction('r',db.documents,db.syncState,async()=>{
    const local=(await db.documents.get(ownerId))??emptyPlan(ownerId);
    validatePlan(local,ownerId);
    const baseline=(await db.syncState.get(ownerId))??{ownerId,cloudRevision:0,base:null,enabled:false};
    if(baseline.base)validatePlan(baseline.base,ownerId);
    return {local,baseline};
  });
}
async function recordCloudResult(ownerId:string,started:FinancialPlan,merged:FinancialPlan,server:PlanningCloudSnapshot,scope?:string):Promise<{plan:FinancialPlan;changedLocally:boolean}>{
  const db=planningDb(scope);
  verifyPlanningCloudSnapshot(ownerId,server);
  if(!server.document)throw new Error('O servidor não confirmou o Planejamento.');
  const confirmed=server.document;
  return db.transaction('rw',db.documents,db.syncState,async()=>{
    const current=(await db.documents.get(ownerId))??emptyPlan(ownerId);
    validatePlan(current,ownerId);
    const state=await db.syncState.get(ownerId);
    if(!state?.enabled)throw new Error('Sincronização desativada durante a operação.');
    if(state.cloudRevision>server.revision)throw new PlanningCloudConflict('Uma sincronização mais recente já foi confirmada.');
    const unchanged=current.revision===started.revision&&samePlanContent(current,started);
    // Reconcile edits made while the request was in flight against the original local copy.
    // An ambiguous overlap aborts this transaction, preserving the local copy and baseline.
    const reconciled=unchanged?merged:mergePlanningThreeWay(ownerId,started,current,confirmed);
    const plan=samePlanContent(current,reconciled)?current:{...reconciled,revision:current.revision+1};
    validatePlan(plan,ownerId);
    if(plan!==current)await db.documents.put(plan);
    await db.syncState.put({
      ownerId,enabled:true,cloudRevision:server.revision,base:confirmed
    });
    return {plan,changedLocally:!unchanged};
  });
}

/** One foreground reconciliation. No financial event, balance or receipt can be written. */
export async function syncPlanningCloud(ownerId:string,cloud:PlanningCloudPort,scope?:string):Promise<{plan:FinancialPlan;changedLocally:boolean;cloudRevision:number}> {
  const {local,baseline}=await readSyncSnapshot(ownerId,scope);
  if(!baseline.enabled)throw new Error('Ative a sincronização do Planejamento antes de enviar dados.');
  const initial=await cloud.read();
  verifyPlanningCloudSnapshot(ownerId,initial);
  if(initial.revision<baseline.cloudRevision)
    throw new PlanningCloudConflict('O servidor parece ter perdido uma versão anterior. Nada foi sobrescrito.');

  let remote=initial;
  let merged=mergePlanningThreeWay(ownerId,baseline.base,local,remote.document);
  for(let attempt=0;attempt<3;attempt++){
    if(remote.document&&samePlanContent(remote.document,merged))break;
    if(!(await readPlanningCloudEnabled(ownerId,scope)))throw new Error('Sincronização pausada.');
    const result=await cloud.write(remote.revision,merged);
    verifyPlanningCloudSnapshot(ownerId,result);
    remote=result;
    if(result.applied){
      if(!result.document||!samePlanContent(result.document,merged))throw new Error('O servidor não confirmou o conteúdo enviado.');
      break;
    }
    if(attempt===2)throw new PlanningCloudConflict('Houve muitas alterações concorrentes. Tente sincronizar novamente.');
    merged=mergePlanningThreeWay(ownerId,baseline.base,local,result.document);
  }
  if(!remote.document)throw new Error('Sincronização sem confirmação do servidor.');
  const saved=await recordCloudResult(ownerId,local,merged,remote,scope);
  return {...saved,cloudRevision:remote.revision};
}

/** Verify the exact exported revision in a disposable Planning database.
 * Do not merge it into the active document or restore remote sync authorization. */
export async function verifyPlanningRecoveryPersistence(ownerId:string,raw:string,labId:string){
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(labId))throw new Error('Contexto inválido.');
  const parsed:unknown=JSON.parse(raw);validatePlan(parsed,ownerId);
  const name='atlas-financeiro:recovery-lab:planning:'+labId;
  let lab=new PlanningDb(name);
  try{
    await lab.transaction('rw',lab.documents,lab.syncState,async()=>{
      if(await lab.documents.count()||await lab.syncState.count())throw new Error('Base temporária ocupada.');
      await lab.documents.add(parsed);
    });
    lab.close();lab=new PlanningDb(name);
    const reopened=await lab.documents.get(ownerId);
    validatePlan(reopened,ownerId);
    if(JSON.stringify(reopened)!==JSON.stringify(parsed)||await lab.syncState.count()!==0)throw new Error('Planejamento temporário divergente.');
  }finally{lab.close();await Dexie.delete(name);}
}
