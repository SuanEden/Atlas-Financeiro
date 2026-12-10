import 'fake-indexeddb/auto';
import {expect,it} from 'vitest';
import {factoryAuxiliaryScope,factoryStorage,verifyFactoryAuxiliaryCheckpoint} from '../../src/remote/factory-auxiliary-checkpoint';
import {readPlanning,mutatePlanning,readPlanningCloudEnabled,setPlanningCloudEnabled} from '../../src/planning/store';
import {LiabilityStore} from '../../src/application/liability-store';
import {BudgetStore} from '../../src/application/budget-sync';
function memory():Storage{const m=new Map<string,string>();return {get length(){return m.size;},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>{m.set(k,v);},removeItem:k=>{m.delete(k);},clear:()=>m.clear()};}
it('isola chaves, planejamento, orçamento e autorização de obrigações por geração sem apagar origem',async()=>{
 const owner=crypto.randomUUID(),generation=crypto.randomUUID(),server='synthetic',scope=factoryAuxiliaryScope(server,generation),storage=memory();
 const prior='atlas:pluggy-mappings:v1:'+owner;storage.setItem(prior,'legacy');
 await mutatePlanning(owner,p=>({...p,revision:p.revision+1}));await setPlanningCloudEnabled(owner,true);
 const oldLiability=new LiabilityStore(owner,server),oldBudget=new BudgetStore(owner,server);
 try{
  await oldLiability.enableSync();await oldBudget.receive([]);
  expect(await verifyFactoryAuxiliaryCheckpoint(owner,server,generation,storage,()=>true)).toEqual({scope});
  expect((await readPlanning(owner)).revision).toBe(1);expect(await readPlanningCloudEnabled(owner)).toBe(true);
  expect((await readPlanning(owner,scope)).revision).toBe(0);expect(await readPlanningCloudEnabled(owner,scope)).toBe(false);
  const scoped=factoryStorage(storage,owner,scope),other=factoryStorage(storage,owner,factoryAuxiliaryScope(server,crypto.randomUUID()));
  expect(scoped.getItem(prior)).toBeNull();scoped.setItem(prior,'new');expect(scoped.getItem(prior)).toBe('new');expect(other.getItem(prior)).toBeNull();
  expect(storage.getItem(prior)).toBe('legacy');await expect(verifyFactoryAuxiliaryCheckpoint(owner,server,generation,storage,()=>true)).rejects.toThrow(/não está vazio/);
  scoped.clear();expect(storage.getItem(prior)).toBe('legacy');
  await mutatePlanning(owner,p=>({...p,revision:p.revision+1}),scope);
  await expect(verifyFactoryAuxiliaryCheckpoint(owner,server,generation,storage,()=>true)).rejects.toThrow(/não está vazio/);
  expect((await readPlanning(owner)).revision).toBe(1);expect((await oldLiability.syncState()).enabled).toBe(true);expect((await oldBudget.read()).confirmed).toEqual([]);
 }finally{oldLiability.close();oldBudget.close();}
});
