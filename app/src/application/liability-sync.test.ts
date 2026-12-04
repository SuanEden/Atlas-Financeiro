import 'fake-indexeddb/auto';
import {describe,it,expect,afterEach,vi} from 'vitest';
import {LiabilityStore,liabilityPrefix,type LiabilityPort} from './liability-store';
import {syncLiabilities} from './liability-sync';
import type {Goal,LiabilityRecord} from '../domain/liabilities';
const stores:LiabilityStore[]=[];
const open=(owner:string=crypto.randomUUID())=>{const store=new LiabilityStore(owner,'sync-test');stores.push(store);return store;};
const goal=(name='Meta teste'):Goal=>({id:crypto.randomUUID(),kind:'goal',name,targetCents:'10000',date:'2026-12-03',due:'2027-01-01'});
function remote(initial:LiabilityRecord[]=[]):LiabilityPort{let rows=initial;return {read:async()=>rows,append:vi.fn(async next=>{if(!liabilityPrefix(rows,next)&&!liabilityPrefix(next,rows))throw Error('Conflict');if(next.length>rows.length)rows=next;return rows;})};}
afterEach(()=>stores.splice(0).forEach(s=>s.close()));
describe('sincronização de compromissos',()=>{
 it('não envia registros legados antes da autorização, depois preserva IDs e replay',async()=>{const s=open(),g=goal(),port=remote();await s.update(()=>[g]);await syncLiabilities(s,port,()=>true,()=>true);expect(port.append).not.toHaveBeenCalled();expect((await s.syncState()).enabled).toBe(false);await s.enableSync();await syncLiabilities(s,port,()=>true,()=>true);expect(await port.read()).toEqual([g]);expect((await s.syncState()).confirmed).toBe(1);await syncLiabilities(s,port,()=>true,()=>true);expect(port.append).toHaveBeenCalledTimes(1);});
 it('sincroniza configurações versionadas de cartão e vencimento próprio da compra',async()=>{
  const s=open(),card={id:crypto.randomUUID(),kind:'card' as const,name:'Cartão',limitCents:'100000',closingDay:20,dueDay:5};
  const settings={id:crypto.randomUUID(),kind:'card_settings' as const,cardId:card.id,name:'Cartão atualizado',limitCents:'150000',closingDay:18,dueDay:10,archived:false};
  const purchase={id:crypto.randomUUID(),kind:'purchase' as const,cardId:card.id,name:'Compra nova',amountCents:'30000',date:'2026-12-04',firstDue:'2027-01-10',installments:3,dueDay:10};
  const history:LiabilityRecord[]=[card,settings,purchase],port=remote();
  await s.update(()=>history);await s.enableSync();
  await syncLiabilities(s,port,()=>true,()=>true);
  expect(await port.read()).toEqual(history);
  expect(await s.read()).toEqual(history);
 });
 it('recebe outro aparelho e conserva edição offline após reabrir',async()=>{const s=open(),g=goal(),port=remote([g]);await syncLiabilities(s,port,()=>true,()=>true);expect(await s.read()).toEqual([g]);const h=goal('Outra');await s.update(old=>[...old,h]);const reopened=open(s.ownerId);expect(await reopened.read()).toEqual([g,h]);await syncLiabilities(reopened,port,()=>true,()=>false);expect(await port.read()).toEqual([g]);await syncLiabilities(reopened,port,()=>true,()=>true);expect(await port.read()).toEqual([g,h]);});
 it('bloqueia divergências e histórico truncado sem apagar registros',async()=>{const s=open(),g=goal(),h=goal('Outra'),port=remote([g]);await syncLiabilities(s,port,()=>true,()=>true);await s.update(old=>[...old,h]);const divergent=remote([g,goal('Concorrente')]);await syncLiabilities(s,divergent,()=>true,()=>true);expect((await s.syncState()).conflict).toBe(true);expect(await s.read()).toEqual([g,h]);expect(divergent.append).not.toHaveBeenCalled();await s.receiveRemote([]);expect((await s.syncState()).conflict).toBe(true);expect(await s.read()).toEqual([g,h]);});
 it('aceita ordem de campos JSONB diferente, mas não alteração de valor',()=>{const g=goal(),reordered=Object.fromEntries(Object.entries(g).reverse()) as Goal;expect(liabilityPrefix([g],[reordered])).toBe(true);expect(liabilityPrefix([g],[{...g,targetCents:'20000'}])).toBe(false);});
 it('não grava ao mudar a sessão durante leitura',async()=>{const s=open(),g=goal();let allowed=true;const port:LiabilityPort={read:async()=>{allowed=false;return [g];},append:async()=>[g]};await syncLiabilities(s,port,()=>allowed,()=>allowed);expect(await s.read()).toEqual([]);});
});
