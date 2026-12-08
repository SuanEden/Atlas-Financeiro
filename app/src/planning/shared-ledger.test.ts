import {expect,it} from 'vitest';
import {equalParticipantShares,sharedLedgerEvents,sharedLedgerCheck} from './shared-ledger';
import type {FinancialDataset,FinancialEvent} from '../domain';
import type {SharedExpense} from './model';
const event=(id:string,kind:'income'|'expense',amountCents:bigint):FinancialEvent=>({id,userId:'u',accountId:'a',kind,source:'manual',status:'confirmed',certainty:'confirmed',amountCents,description:'Sintético',competenceDate:'2026-12-01',...(kind==='income'?{categoryId:'r'}:{})});
it('divide centavos sem perda e só confere reembolsos classificados, liquidados e ativos',()=>{
 const expenses=event('e','expense',1001n),refund=event('r1','income',301n);
 const data:FinancialDataset={accounts:[],categories:[{id:'r',userId:'u',name:'Reembolsos',kind:'income'}],events:[expenses,refund],postings:[],settlements:[expenses,refund].map(e=>({id:'s'+e.id,userId:'u',eventId:e.id,amountCents:e.amountCents,paymentDate:'2026-12-01',settlementDate:'2026-12-01'}))};
 const row:SharedExpense={id:'sh',name:'Compra',totalCents:1001,personalCents:400,participants:['A','B'],contributions:[{id:'c',participant:'A',cents:301,on:'2026-12-01',linkedEventId:'r1'}],carriedCreditCents:0,status:'active',equalSplit:true,linkedExpenseId:'e'};
 expect(equalParticipantShares(row)).toEqual([{participant:'A',expected:301n,received:301n,pending:0n},{participant:'B',expected:300n,received:0n,pending:300n}]);
 expect(sharedLedgerCheck(row,sharedLedgerEvents(data,'u','expense','2026-12-07'),sharedLedgerEvents(data,'u','income','2026-12-07'))).toEqual({invalidExpense:false,verifiedCents:301n,invalidCount:0});
 data.events.push({...refund,id:'rev',reversesEventId:'r1'});
 expect(sharedLedgerCheck(row,[],sharedLedgerEvents(data,'u','income','2026-12-07'))).toEqual({invalidExpense:true,verifiedCents:0n,invalidCount:1});
 expect(sharedLedgerEvents(data,'other','income','2026-12-07')).toEqual([]);
});

it('aceita partes desiguais sem mudar o dinheiro recebido',()=>{
 const row:SharedExpense={id:'s',name:'Compra',totalCents:1000,personalCents:200,participants:['A','B'],contributions:[],carriedCreditCents:0,status:'active',participantShares:[{participant:'A',cents:700},{participant:'B',cents:100}]};
 expect(equalParticipantShares(row).map(s=>s.pending)).toEqual([700n,100n]);
});
