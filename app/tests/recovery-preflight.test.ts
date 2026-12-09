import 'fake-indexeddb/auto';
import {RecoveryGenerations} from '../src/application/recovery-generations';
import {expect,it} from 'vitest';
import {createBackupPackage} from '../src/application/complete-backup';
import {rehearseRecovery} from '../src/application/recovery-preflight';
import {serializeLocalBackup} from '../src/backup/local-backup';
import {jsonDigest} from '../src/sync/protocol';
import {recoveryFixture} from './recovery-fixture';
import {calculateAvailabilityBalances} from '../src/domain';
import {LocalFinancialStore} from '../src/persistence';
import {LocalSyncStore} from '../src/sync/local-sync-store';
import {exportSyncBackup} from '../src/sync/export-backup';
import Dexie from 'dexie';
import {verifyRecoveryPersistence} from '../src/application/recovery-persistence';
it('rehearses a complete local package in isolation and rejects a mismatched nested owner',async()=>{
 const owner=crypto.randomUUID(),serverId='local';
 const data={accounts:[],categories:[],events:[],settlements:[],postings:[],outbox:[]};
 const liability={format:'atlas-liabilities-local',version:1,ownerId:owner,serverId,records:[]};
 const bank={format:'atlas-bank-reconciliation',version:1,ownerId:owner,serverId,rows:[]};
 const sections={finance:serializeLocalBackup(data,owner),liabilities:JSON.stringify({...liability,integritySha256:await jsonDigest(liability)}),budget:null,localBudget:'{"format":"atlas-budget-v2","localHistory":[]}',bankReconciliations:JSON.stringify({...bank,integritySha256:await jsonDigest(bank)}),assets:'[]',billPayments:'[]'};
 const result=await rehearseRecovery(await createBackupPackage(owner,serverId,sections),owner,serverId);
 expect(result).toMatchObject({accounts:0,events:0,pending:0,liabilities:0,assets:0,links:0,bank:0});
 const valid=await createBackupPackage(owner,serverId,sections);
 const store=new RecoveryGenerations(owner,serverId);const other=crypto.randomUUID();const foreign=new RecoveryGenerations(other,serverId);
 try{const saved=await store.stage(valid);expect((await store.stage(valid)).id).toBe(saved.id);expect(await store.read(saved.id)).toBe(valid);expect(await foreign.list()).toHaveLength(0);await expect(foreign.read(saved.id)).rejects.toThrow();await expect(foreign.remove(saved.id)).rejects.toThrow();await expect(store.stage(valid.replace('atlas-budget-v2','bad'))).rejects.toThrow();expect(await store.list()).toHaveLength(1);await store.remove(saved.id);expect(await store.list()).toHaveLength(0);}finally{store.close();foreign.close();}
 await expect(rehearseRecovery(await createBackupPackage(owner,serverId,{...sections,finance:serializeLocalBackup(data,other)}),owner,serverId)).rejects.toThrow(/incompatível/);
});

it('seleciona e reverte gerações atomicamente apenas no laboratório, com valores exatos e isolamento',async()=>{
 const owner=crypto.randomUUID(),server='local';
 const state=recoveryFixture(owner);
 const empty={accounts:[],categories:[],events:[],settlements:[],postings:[],outbox:[]};
 const liability={format:'atlas-liabilities-local',version:1,ownerId:owner,serverId:server,records:[]};
 const bank={format:'atlas-bank-reconciliation',version:1,ownerId:owner,serverId:server,rows:[]};
 const sections={finance:serializeLocalBackup(empty,owner),liabilities:JSON.stringify({...liability,integritySha256:await jsonDigest(liability)}),budget:null,localBudget:'{"format":"atlas-budget-v2","localHistory":[]}',bankReconciliations:JSON.stringify({...bank,integritySha256:await jsonDigest(bank)}),assets:'[]',billPayments:'[]'};
 const store=new RecoveryGenerations(owner,server),other=new RecoveryGenerations(crypto.randomUUID(),server);
 try{
  const first=await store.stage(await createBackupPackage(owner,server,sections));
  const second=await store.stage(await createBackupPackage(owner,server,{...sections,finance:serializeLocalBackup(state,owner)}));
  expect(await store.selection()).toBeNull();
  const active=new LocalFinancialStore(owner);
  try{
   expect((await active.readLocalState()).accounts).toHaveLength(0);
   expect(await store.verifyPersistence(second.id)).toMatchObject({events:state.events.length,pending:state.outbox.length});
   expect((await active.readLocalState()).accounts).toHaveLength(0);
   expect((await Dexie.getDatabaseNames()).some(n=>n.startsWith('atlas-financeiro:recovery-lab:'+owner+':'))).toBe(false);
  }finally{active.close();await Dexie.delete(active.databaseName);}
  const tab=new RecoveryGenerations(owner,server);
  try{
   const initial=await tab.selectionSnapshot();expect(initial).toEqual({revision:null,selection:null});
   await store.select(first.id,initial.revision);
   await expect(tab.select(second.id,initial.revision)).rejects.toThrow(/outra aba/);
   const firstPointer=await tab.selectionSnapshot();expect(firstPointer.selection?.current.id).toBe(first.id);
   await store.select(second.id,firstPointer.revision);
   await expect(tab.clearSelection(firstPointer.revision)).rejects.toThrow(/outra aba/);
   await expect(tab.rollback(firstPointer.revision)).rejects.toThrow(/outra aba/);
  }finally{tab.close();}
  expect((await store.selection())?.current.summary.totalCents).toBe(calculateAvailabilityBalances(state).totalCents.toString());
  expect((await store.selection())?.previous?.id).toBe(first.id);
  await expect(other.select(first.id)).rejects.toThrow();
  await expect(store.select(crypto.randomUUID())).rejects.toThrow();
  expect((await store.selection())?.current.id).toBe(second.id);
  await expect(store.remove(first.id)).rejects.toThrow();
  await store.rollback();expect((await store.selection())?.current.id).toBe(first.id);
  const reopened=new RecoveryGenerations(owner,server);
  try{expect((await reopened.selection())?.previous?.id).toBe(second.id);}finally{reopened.close();}
  expect(await other.selection()).toBeNull();
  const selectedBeforeClear=await store.selectionSnapshot();
  await store.clearSelection(selectedBeforeClear.revision);expect(await store.selection()).toBeNull();
  const cleared=await store.selectionSnapshot();expect(cleared.revision).not.toBeNull();expect(cleared.revision).not.toBe(selectedBeforeClear.revision);
  await expect(store.select(second.id,null)).rejects.toThrow(/outra aba/);
  await expect(store.select(second.id,selectedBeforeClear.revision)).rejects.toThrow(/outra aba/);
  await store.remove(first.id);await store.remove(second.id);
 }finally{store.close();other.close();}
});

it('reconstrói e reabre namespace I3 temporário sem alterar a cópia padrão',async()=>{
 const owner=crypto.randomUUID(),server='synthetic-recovery';const active=new LocalSyncStore(owner,server);
 const liability={format:'atlas-liabilities-local',version:1,ownerId:owner,serverId:server,records:[]};
 const bank={format:'atlas-bank-reconciliation',version:1,ownerId:owner,serverId:server,rows:[]};
 try{
  const before=await exportSyncBackup(active,server);
  const sections={finance:before,liabilities:JSON.stringify({...liability,integritySha256:await jsonDigest(liability)}),budget:null,localBudget:'{"format":"atlas-budget-v2","localHistory":[]}',bankReconciliations:JSON.stringify({...bank,integritySha256:await jsonDigest(bank)}),assets:'[]',billPayments:'[]'};
  const json=await createBackupPackage(owner,server,sections);
  expect(await verifyRecoveryPersistence(json,owner,server)).toMatchObject({accounts:0,events:0,pending:0});
  expect(JSON.parse(await exportSyncBackup(active,server)).integritySha256).toBe(JSON.parse(before).integritySha256);
  expect((await Dexie.getDatabaseNames()).some(n=>n.startsWith('atlas-financeiro:sync:v1:'+server+':'+owner+':recovery-lab-'))).toBe(false);
 }finally{active.close();await Dexie.delete(active.name);}
});

it('persiste todos os módulos presentes, inclusive orçamentos, obrigações e planejamento não vazios',async()=>{
 const owner=crypto.randomUUID(),server='synthetic-full-recovery';
 const active=new LocalSyncStore(owner,server);
 const {LiabilityStore}=await import('../src/application/liability-store');
 const {BudgetStore}=await import('../src/application/budget-sync');
 const {emptyPlan}=await import('../src/planning/model');
 const {readPlanning}=await import('../src/planning/store');
 const {collectOrganizationBackup}=await import('../src/application/organization-backup');
 const organization=collectOrganizationBackup({getItem:key=>key.startsWith('nexo:removed-accounts:v1:')
  ? JSON.stringify([{id:crypto.randomUUID(),archiveVersion:1}]) : null},server+':'+owner);
 const obligations=new LiabilityStore(owner,server),budget=new BudgetStore(owner,server);
 const card={id:crypto.randomUUID(),kind:'card',name:'Cartão sintético',limitCents:'10000',closingDay:5,dueDay:12};
 const liability={format:'atlas-liabilities-local',version:1,ownerId:owner,serverId:server,records:[card]};
 const bank={format:'atlas-bank-reconciliation',version:1,ownerId:owner,serverId:server,rows:[]};
 const revision={id:crypto.randomUUID(),categoryId:crypto.randomUUID(),month:'2026-12',limitCents:'5000',recordedAt:'2026-12-07T12:00:00Z'};
 const change={id:crypto.randomUUID(),categoryId:revision.categoryId,month:revision.month,limitCents:'6000',previousId:revision.id};
 const cloud={format:'atlas-budget-sync-backup',version:1,ownerId:owner,serverId:server,snapshot:{confirmed:[revision],pending:[change],dismissed:[]}};
 const plan={...emptyPlan(owner),revision:4,goals:[{id:crypto.randomUUID(),name:'Meta sintética',targetCents:10000,deadline:null,priority:'high',status:'active',allocations:[]}]};
 try{
  const before=await exportSyncBackup(active,server);
  const raw=await createBackupPackage(owner,server,{finance:before,liabilities:JSON.stringify({...liability,integritySha256:await jsonDigest(liability)}),budget:JSON.stringify({...cloud,integritySha256:await jsonDigest(cloud)}),localBudget:JSON.stringify({format:'atlas-budget-v2',localHistory:[{categoryId:revision.categoryId,month:revision.month,limitCents:'4000',recordedAt:revision.recordedAt}]}),bankReconciliations:JSON.stringify({...bank,integritySha256:await jsonDigest(bank)}),assets:'[]',billPayments:'[]',planning:JSON.stringify(plan),organization:JSON.stringify(organization)});
  const result=await verifyRecoveryPersistence(raw,owner,server);
  expect(result).toMatchObject({liabilities:1,cloudBudgets:2,localBudgets:1,planning:true,missingBudgetReferences:3,persistedModules:['finance','liabilities','budget','planning','localBudget','bankReconciliations','assets','billPayments','organization']});
  expect(await obligations.read()).toEqual([]);expect(await budget.read()).toEqual({confirmed:null,pending:[],dismissed:[]});expect(await readPlanning(owner)).toEqual(emptyPlan(owner));
  expect(JSON.parse(await exportSyncBackup(active,server)).integritySha256).toBe(JSON.parse(before).integritySha256);
  expect((await Dexie.getDatabaseNames()).some(n=>n.startsWith('atlas-financeiro:recovery-lab:'))).toBe(false);
 }finally{obligations.close();budget.close();active.close();await Dexie.delete(active.name);}
});
