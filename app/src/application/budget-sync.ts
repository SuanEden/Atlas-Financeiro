import Dexie,{type EntityTable} from 'dexie';
import {assertEntityId} from '../domain';
import {jsonDigest} from '../sync/protocol';
import {validateBudgetHistory,type BudgetRevision,type BudgetChange,type BudgetPort} from './budget-port';

export interface BudgetSnapshot{confirmed:BudgetRevision[]|null;pending:BudgetChange[];dismissed:BudgetChange[]}
const empty=():BudgetSnapshot=>({confirmed:null,pending:[],dismissed:[]});
const key=(r:{categoryId:string;month:string})=>r.categoryId+':'+r.month;
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const sameValue=(a:BudgetRevision,b:BudgetChange)=>a.id===b.id&&key(a)===key(b)&&a.limitCents===b.limitCents;
export const latest=(history:BudgetRevision[],target:{categoryId:string;month:string})=>[...history].reverse().find(r=>key(r)===key(target));
export function budgetConflict(snapshot:BudgetSnapshot,change:BudgetChange){
 return snapshot.confirmed!==null&&!snapshot.confirmed.some(r=>r.id===change.id)&&(latest(snapshot.confirmed,change)?.id??null)!==change.previousId;
}
function validateChange(value:unknown):BudgetChange{
 if(!value||typeof value!=='object')throw new Error('Alteração de orçamento inválida.');
 const v=value as Record<string,unknown>;
 if(Object.keys(v).sort().join(',')!=='categoryId,id,limitCents,month,previousId')throw new Error('Campos de alteração inválidos.');
 assertEntityId(v.id);assertEntityId(v.categoryId);
 if(v.previousId!==null)assertEntityId(v.previousId);
 if(typeof v.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.month)||Number(v.month.slice(0,4))<1900||!(v.limitCents===null||(typeof v.limitCents==='string'&&/^[1-9]\d{0,10}$/.test(v.limitCents))))throw new Error('Mês ou limite inválido.');
 return {id:v.id,categoryId:v.categoryId,month:v.month,limitCents:v.limitCents,previousId:v.previousId};
}
function validateSnapshot(value:unknown):BudgetSnapshot{
 if(!value||typeof value!=='object')throw new Error('Cópia de orçamento inválida.');
 const v=value as Record<string,unknown>;
 if(Object.keys(v).sort().join(',')!=='confirmed,dismissed,pending'||!Array.isArray(v.pending)||!Array.isArray(v.dismissed))throw new Error('Estrutura de orçamento inválida.');
 const confirmed=v.confirmed===null?null:validateBudgetHistory(v.confirmed);
 const pending=v.pending.map(validateChange),dismissed=v.dismissed.map(validateChange);
 if((confirmed?.length??0)+pending.length+dismissed.length>50000)throw new Error('Cópia excede o limite de registros.');
 if(confirmed===null&&(pending.length||dismissed.length))throw new Error('Pendências sem uma base confirmada.');
 const ids=new Set<string>(),keys=new Set<string>();
 for(const r of confirmed??[]){assertEntityId(r.id);assertEntityId(r.categoryId);ids.add(r.id);}
 for(const r of [...pending,...dismissed]){
  if(ids.has(r.id))throw new Error('Operação repetida na cópia.');
  ids.add(r.id);
  if(r.previousId!==null&&!confirmed?.some(x=>x.id===r.previousId&&key(x)===key(r)))throw new Error('Revisão de origem não encontrada.');
 }
 for(const r of pending){if(keys.has(key(r)))throw new Error('Mais de uma pendência para a mesma categoria e mês.');keys.add(key(r));}
 return {confirmed,pending,dismissed};
}
interface Row{scope:string;snapshot:BudgetSnapshot}
class BudgetDatabase extends Dexie{
 rows!:EntityTable<Row,'scope'>;
 constructor(name:string){super(name);this.version(1).stores({rows:'scope'});}
}
export class BudgetStore{
 readonly #db:BudgetDatabase;
 readonly scope:string;readonly databaseName:string;
 constructor(readonly ownerId:string,readonly serverId:string,device='default',labId?:string){
  assertEntityId(ownerId);if(!/^[a-z0-9.-]{1,100}$/.test(serverId)||!/^[a-z0-9-]{1,60}$/.test(device))throw new Error('Contexto inválido.');
  if(labId!==undefined&&!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(labId))throw new Error('Contexto inválido.');
  this.scope=serverId+':'+ownerId+':'+device;this.databaseName=labId?'atlas-financeiro:recovery-lab:budgets:'+labId:'atlas-financeiro:budget-sync:v1';this.#db=new BudgetDatabase(this.databaseName);
 }
 async read():Promise<BudgetSnapshot>{const row=await this.#db.rows.get(this.scope);return row?validateSnapshot(row.snapshot):empty();}
 private async update(fn:(s:BudgetSnapshot)=>BudgetSnapshot){return this.#db.transaction('rw',this.#db.rows,async()=>{const s=fn(await this.read());const validated=validateSnapshot(s);await this.#db.rows.put({scope:this.scope,snapshot:validated});return validated;});}
 async enqueue(categoryId:string,month:string,limitCents:string|null){
  return this.update(s=>{
   if(s.confirmed===null)throw new Error('Receba o orçamento da nuvem pelo menos uma vez antes de editar offline.');
   const target={categoryId,month};
   if(s.pending.some(r=>key(r)===key(target)))throw new Error('Já existe uma alteração pendente para esta categoria e mês.');
   const prior=latest(s.confirmed,target);
   if((prior?.limitCents??null)===limitCents)return s;
   const change=validateChange({id:crypto.randomUUID(),categoryId,month,limitCents,previousId:prior?.id??null});
   return {...s,pending:[...s.pending,change]};
  });
 }
 async receive(value:BudgetRevision[]){
  const history=validateBudgetHistory(value);
  return this.update(s=>{
   const remote=new Map(history.map(r=>[r.id,r]));
   // Do not silently accept a truncated, stale or rewritten append-only history.
   if(s.confirmed?.some(r=>!equal(remote.get(r.id),r)))throw new Error('Histórico remoto divergente. A cópia local foi preservada.');
   const pending=s.pending.filter(r=>{const ack=remote.get(r.id);if(!ack)return true;if(!sameValue(ack,r))throw new Error('Recibo divergente. A pendência foi preservada.');return false;});
   // A dismissed operation may have been committed before the user accepted the remote version.
   const dismissed=s.dismissed.filter(r=>{const ack=remote.get(r.id);if(!ack)return true;if(!sameValue(ack,r))throw new Error('Histórico de tentativa divergente.');return false;});
   return {...s,confirmed:history,pending,dismissed};
  });
 }
 async acceptRemote(id:string){return this.update(s=>{
  const p=s.pending.find(r=>r.id===id);
  if(!p||!budgetConflict(s,p))throw new Error('Conflito não confirmado. Atualize antes de decidir.');
  return {...s,pending:s.pending.filter(r=>r.id!==id),dismissed:[...s.dismissed,p]};
 });}
 async exportBackup(){
  const snapshot=await this.read();
  if(snapshot.confirmed===null)throw new Error('Ainda não há uma cópia de orçamento recebida.');
  const data={format:'atlas-budget-sync-backup',version:1,ownerId:this.ownerId,serverId:this.serverId,snapshot};
  const json=JSON.stringify({...data,integritySha256:await jsonDigest(data)},null,2);
  if(new TextEncoder().encode(json).byteLength>5*1024*1024)throw new Error('Cópia excede 5 MiB.');
  return json;
 }
 async previewBackup(json:string){return validateBudgetBackup(json,this.ownerId,this.serverId);}
 async restoreBackup(json:string){
  const copy=await this.previewBackup(json);
  return this.update(s=>{
   if(s.confirmed===null)return copy;
   // A freshly associated device may have already received the same or a newer
   // server history. Merge only compatible pending IDs; never replace its base.
   const remote=new Map(s.confirmed.map(r=>[r.id,r]));
   if(copy.confirmed?.some(r=>!equal(remote.get(r.id),r)))throw new Error('O histórico da cópia não está contido no histórico local confirmado. Nenhum dado foi substituído.');
   const pending=[...s.pending],dismissed=[...s.dismissed];
   for(const change of [...copy.dismissed,...copy.pending]){
    const ack=remote.get(change.id);
    if(ack){if(!sameValue(ack,change))throw new Error('Recibo incompatível.');continue;}
    const old=[...pending,...dismissed].find(r=>r.id===change.id);
    if(old){if(!equal(old,change))throw new Error('Operação incompatível.');continue;}
    if(copy.dismissed.some(r=>r.id===change.id)){dismissed.push(change);continue;}
    if(pending.some(r=>key(r)===key(change)))throw new Error('Já existe outra pendência para esta categoria e mês. Nenhum dado foi substituído.');
    pending.push(change);
   }
   return {...s,pending,dismissed};
  });
 }
 close(){this.#db.close();}
}
/** Receive before sending; never resolve a competing edit without the owner. */
export async function syncBudgets(store:BudgetStore,port:BudgetPort,canRead:()=>boolean,canSend:()=>boolean){
 if(!canRead())return;
 const remote=await port.read();if(!canRead())return;
 await store.receive(remote);
 const snapshot=await store.read();
 for(const operation of snapshot.pending){
  if(!canRead()||!canSend())return;
  const current=await store.read();
  if(!current.pending.some(p=>p.id===operation.id)||budgetConflict(current,operation))continue;
  if(!canRead()||!canSend())return;
  const result=await port.append(operation);
  if(!canRead())return;
  if(!result.some(r=>sameValue(r,operation)))throw new Error('O servidor não confirmou a operação.');
  await store.receive(result);
 }
}

export async function validateBudgetBackup(json:string,ownerId:string,serverId:string){
  if(new TextEncoder().encode(json).byteLength>5*1024*1024)throw new Error('Cópia excede 5 MiB.');
  const raw=JSON.parse(json) as Record<string,unknown>;
  if(!raw||Object.keys(raw).sort().join(',')!=='format,integritySha256,ownerId,serverId,snapshot,version'||raw.format!=='atlas-budget-sync-backup'||raw.version!==1||raw.ownerId!==ownerId||raw.serverId!==serverId)throw new Error('Formato, conta ou servidor incompatível.');
  const {integritySha256,...data}=raw;
  if(typeof integritySha256!=='string'||await jsonDigest(data)!==integritySha256)throw new Error('Integridade da cópia inválida.');
  const snapshot=validateSnapshot(raw.snapshot);
  if(snapshot.confirmed===null)throw new Error('Cópia sem histórico confirmado.');
  return snapshot;
 }
