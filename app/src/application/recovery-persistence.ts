import Dexie from 'dexie';
import {inspectBackupPackage} from './complete-backup';
import {rehearseRecovery} from './recovery-preflight';
import {canonicalLocalState,validateI2Backup} from '../backup/validate-i2-backup';
import {LocalFinancialStore} from '../persistence';
import {LocalSyncStore,snapshotKey,validateSyncBackup} from '../sync/local-sync-store';
import {serializeFinancialDataset} from '../serialization';

/** Prove persistence and reopening using a fresh, random, disposable namespace.
 * Never accesses the default financial database, session storage or network.
 * Auxiliaries are validated by the package rehearsal, not activated globally. */
export async function verifyRecoveryPersistence(json:string,owner:string,server:string){
 const summary=await rehearseRecovery(json,owner,server);
 const sections=await inspectBackupPackage(json,owner,server);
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
 return summary;
}
