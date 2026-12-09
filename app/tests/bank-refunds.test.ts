import {describe,it,expect} from 'vitest';
import {addBankRefundLink,bankRefundCandidates,bankRefundsInPeriod,confirmedBankRefunds} from '../src/domain/bank-refunds';
import {calculateCashTotals,calculateAccountBalance} from '../src/domain/calculations';
import {monthlyFinancialReport} from '../src/domain/financial-insights';
import type {FinancialDataset,FinancialEvent} from '../src/domain';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',account='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',purchase='cccccccc-cccc-4ccc-8ccc-cccccccccccc',refund='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const base={userId:owner,source:'import' as const,status:'confirmed' as const,certainty:'confirmed' as const,amountCents:1590n,accountId:account,competenceDate:'2026-12-04'};
const events:FinancialEvent[]=[{...base,id:purchase,kind:'expense',description:'Compra no débito via NuPay|Uber'},{...base,id:refund,kind:'income',description:'Estorno - Compra no débito via NuPay'}];
const data:FinancialDataset={accounts:[{id:account,userId:owner,name:'Conta',kind:'checking',availability:'free'}],categories:[],events,settlements:events.map(e=>({id:e.id+'s',userId:owner,eventId:e.id,amountCents:e.amountCents,paymentDate:e.competenceDate,settlementDate:e.competenceDate})),postings:events.map(e=>({id:e.id+'p',userId:owner,settlementId:e.id+'s',accountId:account,amountCents:e.kind==='income'?1590n:-1590n}))};
describe('estorno bancário conciliado',()=>{
 it('sugere compra integral, mas não altera os indicadores antes da confirmação',()=>{expect(bankRefundCandidates(data,owner,refund,[]).map(e=>e.id)).toEqual([purchase]);expect(confirmedBankRefunds(data).size).toBe(0);expect(bankRefundCandidates(data,'other',refund,[])).toEqual([]);});
 it('confirma sem adicionar lançamentos e exclui estorno de renda própria no relatório líquido',()=>{const links=addBankRefundLink(data,owner,[],refund,purchase);const projection={...data,bankRefundLinks:links};expect(confirmedBankRefunds(projection).get(refund)?.id).toBe(purchase);expect(bankRefundsInPeriod(projection,'2026-12-01','2026-12-31')).toBe(1590n);const report=monthlyFinancialReport(projection,'2026-12','2026-12-09');expect(report.bankRefundCents).toBe(1590n);expect(report.incomeExcludingReimbursementsCents).toBe(0n);expect(report.expensesNetOfReimbursementsCents).toBe(0n);expect(calculateCashTotals(projection,{start:'2026-12-01',end:'2026-12-31'}).resultCents).toBe(0n);expect(calculateAccountBalance(projection,account)).toBe(0n);expect(projection.events).toBe(data.events);expect(()=>addBankRefundLink(data,owner,links,refund,purchase)).toThrow();});
 it('recusa valor divergente e reverte a projeção se a compra não está mais ativa',()=>{expect(bankRefundCandidates({...data,events:[events[0]!,{...events[1]!,amountCents:1n}]},owner,refund,[])).toEqual([]);const links=addBankRefundLink(data,owner,[],refund,purchase);expect(confirmedBankRefunds({...data,bankRefundLinks:links,events:[...events,{...events[0]!,id:'reversal',reversesEventId:purchase}]}).size).toBe(0);});
});

it('vincula créditos parciais em meses diferentes sem exceder o valor original', () => {
 const credits: FinancialEvent[] = [
  {...events[1]!, amountCents: 600n},
  {...events[1]!, id: crypto.randomUUID(), amountCents: 990n, competenceDate: '2027-01-02'},
  {...events[1]!, id: crypto.randomUUID(), amountCents: 1n, competenceDate: '2027-01-03'},
 ];
 const dataset = {
  ...data,
  events: [events[0]!, ...credits],
  settlements: [
   data.settlements[0]!,
   ...credits.map(event => ({id: crypto.randomUUID(), userId: owner, eventId: event.id,
    amountCents: event.amountCents, paymentDate: event.competenceDate, settlementDate: event.competenceDate})),
  ],
 };
 const first = addBankRefundLink(dataset, owner, [], credits[0]!.id, purchase);
 const links = addBankRefundLink(dataset, owner, first, credits[1]!.id, purchase);
 const projected = {...dataset, bankRefundLinks: links};
 expect(confirmedBankRefunds(projected).size).toBe(2);
 expect(bankRefundCandidates(dataset, owner, credits[2]!.id, links)).toEqual([]);
 expect(bankRefundsInPeriod(projected, '2026-12-01', '2026-12-31')).toBe(600n);
 expect(bankRefundsInPeriod(projected, '2027-01-01', '2027-01-31')).toBe(990n);
});
