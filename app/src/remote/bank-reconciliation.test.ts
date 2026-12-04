import {expect,it} from 'vitest';
import {reconcileExistingBankEvent,filterReconciledCandidates} from './bank-reconciliation';
import type {LocalFinancialState} from '../domain';
import type {BankImportCandidate} from '../application';
it('links one confirmed fully settled event without posting money and rejects reuse',async()=>{
 const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',accountId='account',eventId='event';
 const values=new Map<string,string>();const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v)}} as Storage;
 const candidate:BankImportCandidate={externalKey:'pluggy:item:account:tx',accountId:'account',date:'2026-12-01',description:'PIX',amountCents:1000n,kind:'expense'};
 const state:LocalFinancialState={accounts:[],categories:[],events:[{id:eventId,userId:owner,accountId,kind:'expense',source:'manual',status:'confirmed',certainty:'confirmed',amountCents:1000n,description:'PIX manual',competenceDate:candidate.date}],settlements:[{id:'settlement',userId:owner,eventId,amountCents:1000n,paymentDate:candidate.date,settlementDate:candidate.date}],postings:[],outbox:[]};
 await reconcileExistingBankEvent(storage,owner,'test',candidate,accountId,eventId,state);
 expect(await filterReconciledCandidates(storage,owner,'test',[candidate],state,accountId)).toEqual({remaining:[],linked:1});
 expect(state.events).toHaveLength(1);expect(state.outbox).toHaveLength(0);
 await expect(reconcileExistingBankEvent(storage,owner,'test',{...candidate,externalKey:'pluggy:item:account:other'},accountId,eventId,state)).rejects.toThrow(/já vinculado/);
 await expect(filterReconciledCandidates(storage,owner,'test',[{...candidate,amountCents:1001n}],state,accountId)).rejects.toThrow(/diverge/);
});

it('merges compatible devices, detects conflicting links and respects paused transmission',async()=>{
 const {mergeBankReconciliations,syncBankReconciliations}=await import('./bank-reconciliation');
 const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const row={bankId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',eventId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',accountId:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',date:'2026-12-01',amountCents:'1000',kind:'expense' as const};
 const second={...row,bankId:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',eventId:'ffffffff-ffff-4fff-8fff-ffffffffffff'};
 expect(mergeBankReconciliations([row],[row,second])).toEqual([row,second]);
 expect(()=>mergeBankReconciliations([row],[{...row,eventId:second.eventId}])).toThrow(/Conflito/);
 const values=new Map<string,string>([['atlas:bank-reconciliation:v1:test:'+owner,JSON.stringify([row])]]);
 const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v)}} as Storage;
 let remote=[second],sent=0;
 const port={read:async()=>remote,append:async(x:typeof row)=>{sent++;remote=[...remote,x];return remote;}};
 expect(await syncBankReconciliations(storage,owner,'test',port,()=>true,()=>false)).toEqual({total:2,pending:1});
 expect(sent).toBe(0);
 expect(await syncBankReconciliations(storage,owner,'test',port,()=>true,()=>true)).toEqual({total:2,pending:0});
 expect(sent).toBe(1);
});

it('backs up and restores only matching owner, server and settled events, refusing tampering',async()=>{
 const {exportBankReconciliationBackup,restoreBankReconciliationBackup,validateBankReconciliationBackup,readBankReconciliations}=await import('./bank-reconciliation');
 const owner=crypto.randomUUID(),accountId=crypto.randomUUID(),eventId=crypto.randomUUID(),bankId=crypto.randomUUID(),date='2026-12-01';
 const row={bankId,eventId,accountId,date,amountCents:'1234',kind:'expense' as const};
 const key='atlas:bank-reconciliation:v1:test:'+owner;
 const source=new Map([[key,JSON.stringify([row])]]),target=new Map<string,string>();
 const storage=(m:Map<string,string>)=>({getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v)}} as Storage);
 const state:LocalFinancialState={accounts:[],categories:[],events:[{id:eventId,userId:owner,accountId,kind:'expense',source:'manual',status:'confirmed',certainty:'confirmed',amountCents:1234n,description:'PIX',competenceDate:date}],settlements:[{id:crypto.randomUUID(),userId:owner,eventId,amountCents:1234n,paymentDate:date,settlementDate:date}],postings:[],outbox:[]};
 const json=await exportBankReconciliationBackup(storage(source),owner,'test');
 await expect(validateBankReconciliationBackup(json,owner,'other')).rejects.toThrow(/incompatível/);
 await expect(validateBankReconciliationBackup(json.replace('1234','1235'),owner,'test')).rejects.toThrow(/Integridade/);
 expect(await restoreBankReconciliationBackup(storage(target),owner,'test',json,async()=>state)).toBe(1);
 expect(await restoreBankReconciliationBackup(storage(target),owner,'test',json,async()=>state)).toBe(0);
 expect(readBankReconciliations(storage(target),owner,'test')).toEqual([row]);
 expect(state.events).toHaveLength(1);
});
