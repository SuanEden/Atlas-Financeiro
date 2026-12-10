import {assertEntityId} from '../domain';
import {isFactoryGeneration} from '../auth/session-policy';
import {BudgetStore} from '../application/budget-sync';
import {LiabilityStore} from '../application/liability-store';
import {EncryptedBackupVault} from '../application/encrypted-backup-vault';
import {RecoveryGenerations} from '../application/recovery-generations';
import {readPlanning,readPlanningCloudEnabled} from '../planning/store';
import {emptyPlan} from '../planning/model';
import {canonicalJson} from '../serialization/canonical-json';

/** A local namespace; not a network hostname. Never use this scope as an OAuth
 * origin or Supabase URL. No fallback to previous generation or legacy keys. */
export function factoryAuxiliaryScope(server:string,generation:string){
 if(!/^[a-z0-9.-]{1,100}$/.test(server)||!isFactoryGeneration(generation))throw new Error('Contexto de geração inválido.');
 const scope='factory-'+generation+'.'+server;
 if(scope.length>100)throw new Error('Contexto de geração excede o limite.');
 return scope;
}

/** Immutable storage adapter for modules whose historical key is owner-only.
 * Clear only this namespace. No reads, copies or deletes of legacy keys. */
export function factoryStorage(storage:Storage,owner:string,scope:string):Storage{
 assertEntityId(owner);
 if(!/^factory-[0-9a-f-]{36}\.[a-z0-9.-]+$/.test(scope)||scope.length>100)throw new Error('Contexto de geração inválido.');
 const prefix='atlas:factory-storage:v1:'+scope+':'+owner+':';
 const keys=()=>Array.from({length:storage.length},(_,i)=>storage.key(i)).filter((key):key is string=>key!==null&&key.startsWith(prefix));
 return {
  get length(){return keys().length;},
  key:index=>keys()[index]?.slice(prefix.length)??null,
  getItem:key=>storage.getItem(prefix+key),
  setItem:(key,value)=>storage.setItem(prefix+key,value),
  removeItem:key=>storage.removeItem(prefix+key),
  clear:()=>{for(const key of keys())storage.removeItem(key);}
 };
}

/** Check real stores under a generation-specific scope. Never initialize or
 * mutate the old workspace, and never grant remote write/bank consent. */
export async function verifyFactoryAuxiliaryCheckpoint(owner:string,server:string,generation:string,storage:Storage|undefined,authorized:()=>boolean){
 assertEntityId(owner);const scope=factoryAuxiliaryScope(server,generation);
 if(!authorized())throw new Error('A sessão mudou.');
 const budgets=new BudgetStore(owner,scope),liabilities=new LiabilityStore(owner,scope),vault=new EncryptedBackupVault(owner,scope),recovery=new RecoveryGenerations(owner,scope);
 try{
  const [budget,records,liabilitySync,plan,planningEnabled,copies,generations,selection]=await Promise.all([
   budgets.read(),liabilities.read(),liabilities.syncState(),readPlanning(owner,scope),readPlanningCloudEnabled(owner,scope),vault.list(),recovery.list(),recovery.selection()
  ]);
  if(!authorized())throw new Error('A sessão mudou.');
  if((budget.confirmed?.length??0)||budget.pending.length||budget.dismissed.length||records.length||liabilitySync.enabled||liabilitySync.confirmed||liabilitySync.conflict||planningEnabled||canonicalJson(plan)!==canonicalJson(emptyPlan(owner))||copies.length||generations.length||selection)throw new Error('O namespace auxiliar não está vazio.');
  if(storage){
   if(factoryStorage(storage,owner,scope).length)throw new Error('O armazenamento auxiliar da geração não está vazio.');
   // Reject occupied scope-based keys as well. Includes appearance, rules, draft
   // budgets, reconciliations, automation consent and other scope-based modules.
   for(let i=0;i<storage.length;i++){const key=storage.key(i);if(key?.includes(scope))throw new Error('Existem registros auxiliares nesta geração.');}
  }
  return {scope};
 }finally{budgets.close();liabilities.close();vault.close();recovery.close();}
}
