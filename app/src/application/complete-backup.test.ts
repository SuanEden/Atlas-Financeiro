import {expect,it} from 'vitest';
import {createBackupPackage,inspectBackupPackage,restorePackageModule} from './complete-backup';
import type {LocalFinancialState} from '../domain';
it('checks owner, package integrity and compatible empty asset destinations',async()=>{
 const owner=crypto.randomUUID(),accountId=crypto.randomUUID();
 const asset={id:crypto.randomUUID(),accountId,symbol:'TEST',quantityMicros:'1000000',costPriceMicros:'1000000',marketPriceMicros:'2000000',quoteDate:'2026-12-04'};
 const sections={finance:'{}',liabilities:'{}',budget:null,localBudget:'{}',bankReconciliations:'{}',assets:JSON.stringify([asset]),billPayments:'[]'};
 const json=await createBackupPackage(owner,'test',sections);
 expect(await inspectBackupPackage(json,owner,'test')).toEqual(sections);
 await expect(inspectBackupPackage(json,crypto.randomUUID(),'test')).rejects.toThrow(/incompatível/);
 await expect(inspectBackupPackage(json.replace('TEST','OTHER'),owner,'test')).rejects.toThrow(/Integridade/);
 const map=new Map<string,string>(),storage={getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v)}} as Storage;
 const data:LocalFinancialState={accounts:[{id:accountId,userId:owner,name:'Investimentos',kind:'investment',availability:'restricted'}],categories:[],events:[],settlements:[],postings:[],outbox:[]};
 expect(restorePackageModule(storage,owner,'test','assets',sections,data)).toBe(1);
 expect(restorePackageModule(storage,owner,'test','assets',sections,data)).toBe(0);
 expect(()=>restorePackageModule(storage,owner,'test','assets',{...sections,assets:JSON.stringify([{...asset,symbol:'OTHER'}])},data)).toThrow(/diferente/);
});

it('package v2 includes validated owner-scoped planning while v1 remains compatible',async()=>{
 const owner=crypto.randomUUID();
 const sections={finance:'{}',liabilities:'{}',budget:null,localBudget:'{}',bankReconciliations:'{}',assets:'[]',billPayments:'[]'};
 const planning=JSON.stringify({schemaVersion:1,ownerId:owner,revision:0,goals:[],recurrences:[],obligations:[],shared:[],rules:[],accountPreferences:[]});
 const backup=await createBackupPackage(owner,'test',{...sections,planning});
 expect(JSON.parse(backup).version).toBe(2);
 expect((await inspectBackupPackage(backup,owner,'test')).planning).toBe(planning);
 await expect(inspectBackupPackage(await createBackupPackage(owner,'test',{...sections,planning:planning.replace(owner,crypto.randomUUID())}),owner,'test')).rejects.toThrow();
 expect(JSON.parse(await createBackupPackage(owner,'test',sections)).version).toBe(1);
});

it('package v3 preserves organization data and rejects an invalid section', async () => {
 const {collectOrganizationBackup, organizationStorageEntries} = await import('./organization-backup');
 const owner = crypto.randomUUID();
 const scope = 'local:' + owner;
 const refund = {refundId: crypto.randomUUID(), expenseId: crypto.randomUUID()};
 const data = collectOrganizationBackup({
  getItem: key => key === 'nexo:bank-refunds:v1:' + scope ? JSON.stringify([refund]) : null,
 }, scope);
 const planning = JSON.stringify({schemaVersion:1,ownerId:owner,revision:0,goals:[],recurrences:[],obligations:[],shared:[],rules:[],accountPreferences:[]});
 const sections = {finance:'{}',liabilities:'{}',budget:null,localBudget:'{}',bankReconciliations:'{}',assets:'[]',billPayments:'[]',planning,organization:JSON.stringify(data)};
 const backup = await createBackupPackage(owner,'local',sections);
 expect(JSON.parse(backup).version).toBe(3);
 const decoded = await inspectBackupPackage(backup,owner,'local');
 expect(organizationStorageEntries(JSON.parse(decoded.organization!),scope))
  .toContainEqual(['nexo:bank-refunds:v1:' + scope, JSON.stringify([refund])]);
 const invalid = await createBackupPackage(owner,'local',{...sections,organization:'{}'});
 await expect(inspectBackupPackage(invalid,owner,'local')).rejects.toThrow('Seção de organização financeira inválida.');
});
