import 'fake-indexeddb/auto';
import {describe,it,expect} from 'vitest';
import {LiabilityStore} from './liability-store';
import type {Debt} from '../domain/liabilities';
describe('backup de compromissos',()=>{
 it('preserva registros, protege conta e servidor e recusa substituição ou adulteração',async()=>{
 const owner=crypto.randomUUID(),a=new LiabilityStore(owner,'synthetic-source');
 const d:Debt={id:crypto.randomUUID(),kind:'debt',name:'Dívida sintética',originalCents:'50000',balanceCents:'30000',chargesCents:'1000',firstDue:'2027-01-10',installments:3};
 try{
 await a.update(()=>[d]);
 const reopened=new LiabilityStore(owner,'synthetic-source');expect(await reopened.read()).toEqual([d]);
 const json=await a.exportBackup();await reopened.restoreBackup(json);
 await expect(a.restoreBackup(json.replace('"30000"','"30001"'))).rejects.toThrow();
 const foreign=new LiabilityStore(crypto.randomUUID(),'synthetic-source');
 await expect(foreign.restoreBackup(json)).rejects.toThrow();expect(await foreign.read()).toEqual([]);foreign.close();
 await a.update(old=>[...old,{...d,id:crypto.randomUUID()}]);
 await expect(a.restoreBackup(json)).rejects.toThrow();expect(await a.read()).toHaveLength(2);
 reopened.close();
 }finally{a.close();}
 });
});
