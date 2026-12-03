import 'fake-indexeddb/auto';
import {describe,it,expect,afterEach,vi} from 'vitest';
import {BudgetStore,budgetConflict,syncBudgets} from './budget-sync';
import type {BudgetRevision,BudgetPort} from './budget-port';
const stores:BudgetStore[]=[];
const open=(owner:string=crypto.randomUUID(),device='default')=>{const s=new BudgetStore(owner,'synthetic-test',device);stores.push(s);return s;};
afterEach(()=>stores.splice(0).forEach(s=>s.close()));
const revision=(categoryId:string,limitCents:string):BudgetRevision=>({id:crypto.randomUUID(),categoryId,month:'2026-12',limitCents,recordedAt:'2026-12-03T12:00:00.000Z'});
function remote(initial:BudgetRevision[]=[]):BudgetPort{
 let history=[...initial];return {read:async()=>history,append:async c=>{if(!history.some(r=>r.id===c.id))history=[...history,{id:c.id,categoryId:c.categoryId,month:c.month,limitCents:c.limitCents,recordedAt:'2026-12-03T13:00:00.000Z'}];return history;}};
}
describe('orçamento offline e recuperação',()=>{
 it('exige base recebida, persiste a fila em outra instância e confirma sem duplicar',async()=>{
  const a=open(),cat=crypto.randomUUID(),port=remote();
  await expect(a.enqueue(cat,'2026-12','50000')).rejects.toThrow();
  await syncBudgets(a,port,()=>true,()=>false);
  await a.enqueue(cat,'2026-12','50000');
  const reopened=open(a.ownerId);
  expect((await reopened.read()).pending).toHaveLength(1);
  await syncBudgets(reopened,port,()=>true,()=>false);
  expect((await port.read())).toHaveLength(0);
  await syncBudgets(reopened,port,()=>true,()=>true);
  await syncBudgets(reopened,port,()=>true,()=>true);
  expect((await reopened.read()).pending).toHaveLength(0);
  expect(await port.read()).toHaveLength(1);
  const phone=open(a.ownerId,'phone');await syncBudgets(phone,port,()=>true,()=>true);
  expect((await phone.read()).confirmed).toEqual((await reopened.read()).confirmed);
 });
 it('preserva uma edição concorrente e exige decisão explícita',async()=>{
  const s=open(),cat=crypto.randomUUID(),base=revision(cat,'10000'),other=revision(cat,'20000');
  await s.receive([base]);await s.enqueue(cat,'2026-12','30000');
  const port=remote([base,other]);const append=vi.spyOn(port,'append');
  await syncBudgets(s,port,()=>true,()=>true);
  const state=await s.read(),p=state.pending[0]!;
  expect(budgetConflict(state,p)).toBe(true);expect(append).not.toHaveBeenCalled();
  await s.acceptRemote(p.id);expect((await s.read()).dismissed).toEqual([p]);
 });
 it('reconhece resposta perdida sem repetir lançamento',async()=>{
  const s=open(),cat=crypto.randomUUID(),port=remote();await s.receive([]);await s.enqueue(cat,'2026-12','100');
  const p=(await s.read()).pending[0]!;await port.append(p);
  const append=vi.spyOn(port,'append');await syncBudgets(s,port,()=>true,()=>true);
  expect(append).not.toHaveBeenCalled();expect((await s.read()).pending).toEqual([]);
 });
 it('recupera histórico e pendências em destino vazio, recusa outro dono, adulteração e cópia diferente',async()=>{
  const s=open(),cat=crypto.randomUUID();await s.receive([revision(cat,'500')]);await s.enqueue(cat,'2026-12','900');
  const json=await s.exportBackup(),target=open(s.ownerId,'new');await target.restoreBackup(json);await target.restoreBackup(json);
  expect(await target.read()).toEqual(await s.read());
  await expect(open().restoreBackup(json)).rejects.toThrow();
  await expect(target.restoreBackup(json.replace('"900"','"901"'))).rejects.toThrow();
  const existing=open(s.ownerId,'existing');await existing.receive([]);
  await expect(existing.restoreBackup(json)).rejects.toThrow();
  expect((await existing.read()).confirmed).toEqual([]);
 });
 it('recupera pendências sobre histórico igual ou mais novo sem sobrescrever, bloqueia colisão',async()=>{
  const s=open(),cat=crypto.randomUUID(),base=revision(cat,'10000'),other=revision(cat,'20000');
  await s.receive([base]);await s.enqueue(cat,'2026-12','30000');
  const json=await s.exportBackup(),target=open(s.ownerId,'phone');
  await target.receive([base,other]);await target.restoreBackup(json);await target.restoreBackup(json);
  const recovered=await target.read();expect(recovered.confirmed).toEqual([base,other]);expect(recovered.pending).toHaveLength(1);expect(budgetConflict(recovered,recovered.pending[0]!)).toBe(true);
  const collision=open(s.ownerId,'collision');await collision.receive([base]);await collision.enqueue(cat,'2026-12','40000');
  const before=await collision.read();await expect(collision.restoreBackup(json)).rejects.toThrow();expect(await collision.read()).toEqual(before);
 });
 it('recusa histórico remoto truncado e preserva a fila',async()=>{
  const s=open(),cat=crypto.randomUUID();await s.receive([revision(cat,'500')]);await s.enqueue(cat,'2026-12','900');
  const before=await s.read();await expect(s.receive([])).rejects.toThrow();expect(await s.read()).toEqual(before);
 });
 it('duas abas não perdem operações concorrentes de categorias diferentes',async()=>{
  const s=open(),tab=open(s.ownerId);await s.receive([]);
  await Promise.all([s.enqueue(crypto.randomUUID(),'2026-12','100'),tab.enqueue(crypto.randomUUID(),'2026-12','200')]);
  expect((await s.read()).pending).toHaveLength(2);
 });
});
