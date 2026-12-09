import Dexie,{type EntityTable} from 'dexie';
import {prepareRecovery} from './recovery-preflight';
import {LiabilityStore} from './liability-store';
import {BudgetStore,validateBudgetBackup} from './budget-sync';
import {verifyPlanningRecoveryPersistence} from '../planning/store';
import {jsonDigest} from '../sync/protocol';
import {canonicalLocalState,validateI2Backup} from '../backup/validate-i2-backup';
import {LocalFinancialStore} from '../persistence';
import {LocalSyncStore,snapshotKey,validateSyncBackup} from '../sync/local-sync-store';
import {serializeFinancialDataset} from '../serialization';

/** Prove persistence and reopening using a fresh, random, disposable namespace.
 * Never accesses the default financial database, session storage or network.
 * All present auxiliary modules are also reopened in disposable stores.
 * No active workspace is selected or replaced. */
export async function verifyRecoveryPersistence(json:string,owner:string,server:string){
 const {summary,sections,storageEntries}=await prepareRecovery(json,owner,server);
 const finance=sections.finance!;
 const nonce=crypto.randomUUID();
 if(JSON.parse(finance).format==='atlas-financeiro-sync-backup'){
  const expected=await validateSyncBackup(finance,owner,server);
  const namespace='recovery-lab-'+nonce;
  let store=new LocalSyncStore(owner,server,namespace);
  const name=store.name;
  try{
   await store.recoverBackup(finance,()=>true); // Local disposable store only, never grants remote access.
   store.close();store=new LocalSyncStore(owner,server,namespace);
   const restored=await store.read();
   if(snapshotKey(restored,owner)!==snapshotKey(expected,owner)||serializeFinancialDataset(restored.projection,owner)!==serializeFinancialDataset(expected.projection,owner))throw new Error('A cópia temporária diverge do arquivo.');
  }finally{store.close();await Dexie.delete(name);}
 }else{
  const expected=validateI2Backup(finance);
  if(expected.userId!==owner||server!=='local')throw new Error('Contexto de recuperação inválido.');
  let store=new LocalFinancialStore(owner,nonce);
  const name=store.databaseName;
  try{
   await store.recoverI2Backup(finance);
   store.close();store=new LocalFinancialStore(owner,nonce);
   if(canonicalLocalState(await store.readLocalState(),owner)!==canonicalLocalState(expected.state,owner))throw new Error('A cópia temporária diverge do arquivo.');
  }finally{store.close();await Dexie.delete(name);}
 }
 const persistedModules=['finance'];
 let liabilities=new LiabilityStore(owner,server,nonce);
 const liabilityName=liabilities.databaseName;
 try{
  await liabilities.restoreBackup(sections.liabilities!);
  liabilities.close();liabilities=new LiabilityStore(owner,server,nonce);
  if(await jsonDigest(await liabilities.read())!==await jsonDigest(JSON.parse(sections.liabilities!).records))throw new Error('Obrigações temporárias divergentes.');
  const sync=await liabilities.syncState();if(sync.enabled||sync.confirmed!==0||sync.conflict)throw new Error('Autorização remota indevida.');
  persistedModules.push('liabilities');
 }finally{liabilities.close();await Dexie.delete(liabilityName);}
 if(sections.budget){
  const expected=await validateBudgetBackup(sections.budget,owner,server);
  let budget=new BudgetStore(owner,server,'default',nonce);const name=budget.databaseName;
  try{
   await budget.restoreBackup(sections.budget);budget.close();budget=new BudgetStore(owner,server,'default',nonce);
   if(await jsonDigest(await budget.read())!==await jsonDigest(expected))throw new Error('Orçamento temporário divergente.');
   persistedModules.push('budget');
  }finally{budget.close();await Dexie.delete(name);}
 }
 if(sections.planning){await verifyPlanningRecoveryPersistence(owner,sections.planning,nonce);persistedModules.push('planning');}
 // The remaining auxiliary modules use localStorage in production. Their real
 // importers ran against the isolated map in prepareRecovery; persist only the
 // resulting key/value pairs in a disposable IndexedDB, never live localStorage.
 const name='atlas-financeiro:recovery-lab:auxiliaries:'+nonce;
 let auxiliary=new AuxiliaryLab(name);
 try{
  await auxiliary.rows.bulkAdd(storageEntries.map(([key,value])=>({key,value})));
  auxiliary.close();auxiliary=new AuxiliaryLab(name);
  const actual=await auxiliary.rows.toArray();
  const expected=storageEntries.map(([key,value])=>({key,value}));
  const order=(rows:{key:string;value:string}[])=>rows.sort((a,b)=>a.key.localeCompare(b.key));
  if(await jsonDigest(order(actual))!==await jsonDigest(order(expected)))throw new Error('Módulos auxiliares temporários divergentes.');
  persistedModules.push('localBudget','bankReconciliations','assets','billPayments');
  if(sections.organization)persistedModules.push('organization');
 }finally{auxiliary.close();await Dexie.delete(name);}
 return {...summary,persistedModules};
}
class AuxiliaryLab extends Dexie{
 rows!:EntityTable<{key:string;value:string},'key'>;
 constructor(name:string){super(name);this.version(1).stores({rows:'&key'});}
}
