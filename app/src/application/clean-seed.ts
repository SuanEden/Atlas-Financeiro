import Dexie from 'dexie';
import {assertEntityId,assertFinancialDataset,type Account,type Category,type LocalFinancialState} from '../domain';
import {emptyPlan,validatePlan,type FinancialPlan,type PlannedRecurrence,type Goal} from '../planning/model';
import {verifyPlanningRecoveryPersistence} from '../planning/store';
import {serializeLocalBackup} from '../backup/local-backup';
import {canonicalLocalState} from '../backup/validate-i2-backup';
import {LocalFinancialStore} from '../persistence';
import {inspectCleanInitialization} from './clean-initialization';

type SeedRow={key:string;name:string};
type Manifest={initialization:{
 accounts:(SeedRow&Pick<Account,'kind'|'availability'>)[];
 categories:(SeedRow&{kind:Category['kind'];parentKey:string|null})[];
 goals:(SeedRow&Pick<Goal,'status'|'priority'|'targetCents'|'deadline'>)[];
 recurrences:(SeedRow&{categoryKey:string;amountCents:number;necessity?:PlannedRecurrence['necessity']})[];
 draftRecurrences:(SeedRow&{categoryKey:string})[];
 budget:{entries:{categoryKey:string;limitCents:number}[]};
}};
export interface CleanSeedCandidate{
 state:LocalFinancialState;
 plan:FinancialPlan;
 provisionalBudgets:{categoryId:string;limitCents:number;month:null}[];
}
/** Allocate fresh IDs only after complete preflight. Never use historical IDs,
 * unknown balances, reference-only data or automated bank rules. */
export async function buildCleanSeed(raw:string,owner:string):Promise<CleanSeedCandidate>{
 assertEntityId(owner);
 await inspectCleanInitialization(raw);
 const source=(JSON.parse(raw) as Manifest).initialization;
 const ids=new Map(source.categories.map(row=>[row.key,crypto.randomUUID()]));
 const categoryId=(key:string)=>{const id=ids.get(key);if(!id)throw new Error('Categoria ausente.');return id;};
 const state:LocalFinancialState={
  accounts:source.accounts.map(a=>({id:crypto.randomUUID(),userId:owner,name:a.name.trim(),kind:a.kind,availability:a.availability})),
  categories:source.categories.map(c=>({id:categoryId(c.key),userId:owner,name:c.name.trim(),kind:c.kind,...(c.parentKey===null?{}:{parentId:categoryId(c.parentKey)})})),
  events:[],settlements:[],postings:[],accountReconciliations:[],outbox:[]
 };
 assertFinancialDataset(state,owner);
 const plan:FinancialPlan={...emptyPlan(owner),revision:1,
  goals:source.goals.map(g=>({id:crypto.randomUUID(),name:g.name.trim(),targetCents:g.targetCents,deadline:g.deadline,priority:g.priority,status:g.status,allocations:[]})),
  recurrences:[...source.recurrences.map((r):PlannedRecurrence=>({id:crypto.randomUUID(),name:r.name.trim(),direction:'expense',cents:r.amountCents,frequency:'monthly',customIntervalDays:null,dueDay:null,necessity:r.necessity??null,status:'active',categoryId:categoryId(r.categoryKey),shared:false})),
   ...source.draftRecurrences.map((r):PlannedRecurrence=>({id:crypto.randomUUID(),name:r.name.trim(),direction:'expense',cents:null,frequency:'monthly',customIntervalDays:null,dueDay:null,necessity:null,status:'draft',categoryId:categoryId(r.categoryKey),shared:false}))]
 };
 validatePlan(plan,owner);
 return {state,plan,provisionalBudgets:source.budget.entries.map(r=>({categoryId:categoryId(r.categoryKey),limitCents:r.limitCents,month:null}))};
}
/** Reopen a disposable financial database after insertion and compare the complete
 * dataset. Verify the planning store separately; budgets remain undated proposals.
 * This never changes the active workspace, storage pointers or cloud. */
export async function rehearseCleanSeed(raw:string,owner:string){
 const candidate=await buildCleanSeed(raw,owner),nonce=crypto.randomUUID();
 let store=new LocalFinancialStore(owner,nonce);const databaseName=store.databaseName;
 try{
  const initial=await store.readLocalState();
  if(Object.values(initial).some(rows=>rows.length))throw new Error('A geração temporária não está vazia.');
  await store.recoverI2Backup(serializeLocalBackup(candidate.state,owner));
  store.close();store=new LocalFinancialStore(owner,nonce);
  const reopened=await store.readLocalState();
  if(canonicalLocalState(reopened,owner)!==canonicalLocalState(candidate.state,owner))throw new Error('Cadastros temporários divergentes.');
  await verifyPlanningRecoveryPersistence(owner,JSON.stringify(candidate.plan),nonce);
  return {accounts:reopened.accounts.length,categories:reopened.categories.length,events:reopened.events.length,pending:reopened.outbox.length,goals:candidate.plan.goals.length,recurrences:candidate.plan.recurrences.length,provisionalBudgets:candidate.provisionalBudgets.length};
 }finally{store.close();await Dexie.delete(databaseName);}
}
