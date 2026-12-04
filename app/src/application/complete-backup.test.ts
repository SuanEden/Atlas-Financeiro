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
