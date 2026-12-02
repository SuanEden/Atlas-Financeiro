import {describe,it,expect} from 'vitest';
import {calculateSafeSpend,calculateBudgetUsage} from './decision';
import type {FinancialDataset,FinancialEvent} from './models';
const owner='owner';
function fixture():FinancialDataset{
 const accounts:FinancialDataset['accounts']=[{id:'free',userId:owner,name:'Livre',kind:'cash',availability:'free'},{id:'reserve',userId:owner,name:'Reserva',kind:'savings',availability:'reserved'},{id:'invest',userId:owner,name:'Investimento',kind:'investment',availability:'free'}];
 return {accounts,categories:[{id:'food',userId:owner,name:'Alimentação',kind:'expense'},{id:'snack',userId:owner,name:'Lanches',kind:'expense',parentId:'food'}],events:[],settlements:accounts.map(a=>({id:'s-'+a.id,userId:owner,eventId:'opening-'+a.id,amountCents:1n,paymentDate:'2026-12-01',settlementDate:'2026-12-01'})),postings:accounts.map((a,i)=>({id:'p-'+a.id,userId:owner,settlementId:'s-'+a.id,accountId:a.id,amountCents:[10000n,5000n,90000n][i]!})),accountReconciliations:accounts.map(a=>({id:'rec-'+a.id,userId:owner,accountId:a.id,balanceCents:0n,referenceDate:'2026-12-01',sourceDescription:'Teste',certainty:'confirmed'}))};
}
function expense(id:string,accountId:string,amountCents:bigint,date='2026-12-20'):FinancialEvent{return {id,userId:owner,accountId,kind:'expense',source:'manual',status:'planned',certainty:'confirmed',amountCents,description:id,competenceDate:date,categoryId:'snack'};}
describe('decisão financeira',()=>{
 it('exclui investimentos e receitas futuras, cobre reserva uma vez',()=>{
 const d=fixture();d.events.push(expense('one','free',2000n),expense('two','reserve',4000n),{...expense('income','free',80000n),kind:'income'});
 expect(calculateSafeSpend(d,'2026-12-02')).toMatchObject({availableCents:10000n,committedCents:6000n,reservedCoverageCents:4000n,safeCents:8000n,through:'2026-12-31'});
 });
 it('inclui atrasados e não usa reserva de outra conta',()=>{
 const d=fixture();d.events.push(expense('late','free',12000n,'2026-11-30'));
 expect(calculateSafeSpend(d,'2026-12-02')).toMatchObject({safeCents:0n,shortfallCents:2000n,reservedCoverageCents:0n});
 });
 it('não afirma saldo seguro sem conciliação',()=>{
 const d=fixture();d.accountReconciliations=[];expect(calculateSafeSpend(d,'2026-12-02').safeCents).toBeUndefined();
 });
 it('agrega subcategorias e estornos separando pendências',()=>{
 const d=fixture();d.events.push({...expense('paid','free',3000n),status:'confirmed'},{...expense('rev','free',1000n),status:'confirmed',reversesEventId:'paid'},expense('pending','free',700n));
 for(const [id,eventId,amountCents] of [['s1','paid',3000n],['s2','rev',1000n]] as const)d.settlements.push({id,userId:owner,eventId,amountCents,paymentDate:'2026-12-02',settlementDate:'2026-12-02'});
 expect(calculateBudgetUsage(d,'2026-12','food','2026-12-02')).toEqual({spentCents:2000n,pendingCents:700n});
 });
});
