import {describe,it,expect} from 'vitest';
import {appendAllocation,appendRenegotiation,appendAdvance,liabilityPosition,goalProgress,validateLiabilities,type Debt,type Goal,type Renegotiation} from './liabilities';
import type {FinancialDataset} from './models';
const id=()=>crypto.randomUUID();
const today='2026-12-03';
function fixture(){
 const owner=id(),eventId=id(),accountId=id();
 const debt:Debt={id:id(),kind:'debt',name:'Credor teste',originalCents:'90000',balanceCents:'90000',chargesCents:'0',firstDue:'2027-01-10',installments:3};
 const data:FinancialDataset={accounts:[],categories:[],events:[{id:eventId,userId:owner,accountId,kind:'expense',source:'manual',status:'confirmed',certainty:'confirmed',amountCents:45000n,description:'Pagamento teste',competenceDate:today}],settlements:[{id:id(),userId:owner,eventId,amountCents:45000n,paymentDate:today,settlementDate:today}],postings:[]};
 return {debt,data,eventId};
}
describe('planejamento de compromissos',()=>{
 it('antecipa duas parcelas parcialmente sem duplicar caixa e recusa excedente',()=>{
  const {debt,data,eventId}=fixture();const records=appendAdvance([debt],data,today,{groupId:debt.id,eventId,amountCents:'45000'});
  expect(liabilityPosition(records,data,today).dues.map(d=>d.remainingCents)).toEqual([0n,15000n,30000n]);
  expect(data.events).toHaveLength(1);
  expect(()=>appendAdvance(records,data,today,{groupId:debt.id,eventId,amountCents:'1'})).toThrow();
 });
 it('renegocia apenas o saldo aberto e reabre revisão após estorno do pagamento anterior',()=>{
  const {debt,data,eventId}=fixture();const paid=appendAllocation([debt],data,today,{id:id(),kind:'allocation',target:debt.id+':0',eventId,amountCents:'30000'});
  const agreement:Renegotiation={id:id(),kind:'renegotiation',debtId:debt.id,previousId:null,previousCents:'60000',totalCents:'50001',firstDue:'2027-02-10',installments:2,date:today,reason:'Acordo teste'};
  const records=appendRenegotiation(paid,data,today,agreement);const p=liabilityPosition(records,data,today);
  expect(p.totalCents).toBe(50001n);expect(p.dues.filter(d=>d.superseded)).toHaveLength(2);expect(p.dues.find(d=>d.id===debt.id+':0')?.paidCents).toBe(30000n);
  expect(()=>appendRenegotiation(records,data,today,agreement)).toThrow();
  data.events.push({...data.events[0]!,id:id(),reversesEventId:eventId});const reversed=liabilityPosition(records,data,today);
  expect(reversed.invalid).toContain(agreement.id);expect(reversed.totalCents).toBe(90000n);
 });
 it('calcula meta com centavos exatos e prazo inclusivo, sem mexer no caixa',()=>{
  const goal:Goal={id:id(),kind:'goal',name:'Meta teste',targetCents:'100001',date:today,due:'2027-01-31'};
  const records=validateLiabilities([goal,{id:id(),kind:'goal_contribution',goalId:goal.id,amountCents:'25000',date:today}]);
  expect(goalProgress(records,goal,today)).toEqual({saved:25000n,remaining:75001n,percent:24,monthly:37501n,overdue:false});
  expect(goalProgress(records,goal,'2027-02-01').monthly).toBeNull();
  expect(()=>validateLiabilities([{...goal,targetCents:'0'}])).toThrow();
 });
});
