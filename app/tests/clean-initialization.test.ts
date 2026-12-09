import 'fake-indexeddb/auto';
import {buildCleanSeed,rehearseCleanSeed} from '../src/application/clean-seed';
import {describe,expect,it} from 'vitest';
import {jsonDigest} from '../src/sync/protocol';
import {inspectCleanInitialization} from '../src/application/clean-initialization';
import {cleanInitializationFixture as fixture} from './clean-initialization-fixture';
async function signed(p:ReturnType<typeof fixture>){return JSON.stringify({...p,integritySha256:await jsonDigest(p)});}
describe('conferência do manifesto de reinício',()=>{
 it('valida e apresenta valores sem gravar registros',async()=>{expect(await inspectCleanInitialization(await signed(fixture()))).toMatchObject({accounts:1,categories:2,goals:1,recurringCents:123,budgetCents:1000});});
 it('recusa integridade adulterada',async()=>{const raw=await signed(fixture());await expect(inspectCleanInitialization(raw.replace('Conta sintética','Outra conta'))).rejects.toThrow('Integridade');});
 it('recusa saldo inventado e eventos históricos',async()=>{const p=fixture();p.initialization.accounts[0]!.openingBalanceCents=100;await expect(inspectCleanInitialization(await signed(p))).rejects.toThrow('saldos iniciais');p.initialization.accounts[0]!.openingBalanceCents=null;p.initialization.newLedgerEvents.push({id:'old'});await expect(inspectCleanInitialization(await signed(p))).rejects.toThrow('deve estar vazio');});
 it('recusa hierarquia circular e orçamento duplicado',async()=>{const p=fixture();p.initialization.categories[0]!.parentKey='expense/child';await expect(inspectCleanInitialization(await signed(p))).rejects.toThrow('circular');p.initialization.categories[0]!.parentKey=null;p.initialization.budget.entries.push({categoryKey:'expense/child',limitCents:10});await expect(inspectCleanInitialization(await signed(p))).rejects.toThrow('sobrepostos');});
 it('recusa manifesto sem isolamento',async()=>{const p=fixture();p.reset.synchronization.rejectOldGenerationWrites=false;await expect(inspectCleanInitialization(await signed(p))).rejects.toThrow('isolamento');});
});

it('materializa IDs inéditos e referências sem saldo, lançamento ou pendência',async()=>{const owner=crypto.randomUUID(),raw=await signed(fixture());const a=await buildCleanSeed(raw,owner),b=await buildCleanSeed(raw,owner);expect(a.state.accounts[0]!.id).not.toBe(b.state.accounts[0]!.id);expect(a.state.categories[1]!.parentId).toBe(a.state.categories[0]!.id);expect(a.plan.recurrences[0]!.categoryId).toBe(a.state.categories[1]!.id);expect(a.state.events).toEqual([]);expect(a.state.outbox).toEqual([]);expect(a.provisionalBudgets[0]!.month).toBeNull();});
it('ensaia base vazia e reabre cadastros em bancos descartáveis',async()=>{expect(await rehearseCleanSeed(await signed(fixture()),crypto.randomUUID())).toEqual({accounts:1,categories:2,goals:1,recurrences:1,events:0,pending:0,provisionalBudgets:1});});
