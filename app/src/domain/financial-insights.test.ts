import {expect,it} from 'vitest';
import {monthlyCashProjection,financialReportCsv,monthlyFinancialReport,financialAlerts,investmentOverview,investmentHistory,monthlyReportJson} from './financial-insights';
import type {FinancialDataset} from './models';
const base:FinancialDataset={accounts:[],categories:[],events:[],settlements:[],postings:[]};
it('does not invent opening balances or treat gross salary as cash',()=>{
 const data:FinancialDataset={...base,accounts:[{id:'a',userId:'u',name:'Banco',kind:'digital',availability:'free'}],events:[{id:'e',userId:'u',accountId:'a',kind:'income',source:'manual',status:'planned',certainty:'estimated',description:'Salário bruto',amountCents:10000n,competenceDate:'2026-12-10'}]};
 const p=monthlyCashProjection(data,'2026-12-04',3);expect(p.rows).toHaveLength(3);expect(p.rows[0]?.incomeCents).toBe(0n);expect(p.rows[0]?.balanceCents).toBeNull();
 expect(investmentOverview(data,'2026-12-04','2026-12').totalCents).toBeNull();
});
it('reports cash by category and escapes spreadsheet formulas',()=>{
 const data:FinancialDataset={...base,categories:[{id:'c',userId:'u',name:'=1+1',kind:'expense'}],events:[{id:'e',userId:'u',accountId:'a',categoryId:'c',kind:'expense',source:'manual',status:'confirmed',certainty:'confirmed',description:'Compra',amountCents:1234n,competenceDate:'2026-12-01'}],settlements:[{id:'s',userId:'u',eventId:'e',amountCents:1234n,paymentDate:'2026-12-01',settlementDate:'2026-12-01'}]};
 const r=monthlyFinancialReport(data,'2026-12','2026-12-04');expect(r.cash.resultCents).toBe(-1234n);expect(financialReportCsv(r)).toContain("'=1+1");expect(financialReportCsv(r)).toContain('12,34');
 expect(financialAlerts(data,[],'2026-12-04').items).toEqual([]);
});

it('fechamento mensal preserva centavos, omite saldos sem referência e distingue mês futuro',()=>{
 const data:FinancialDataset={...base,accounts:[{id:'a',userId:'u',name:'Banco',kind:'digital',availability:'free'}],events:[{id:'e',userId:'u',accountId:'a',kind:'income',source:'manual',status:'confirmed',certainty:'confirmed',description:'Receita',amountCents:12345n,competenceDate:'2026-11-01'}],settlements:[{id:'s',userId:'u',eventId:'e',amountCents:12345n,paymentDate:'2026-11-01',settlementDate:'2026-11-01'}],postings:[{id:'p',userId:'u',accountId:'a',settlementId:'s',amountCents:12345n}]};
 const incomplete=monthlyFinancialReport(data,'2026-11','2026-12-07');expect(incomplete.recordedBalanceCents).toBeNull();
 data.accountReconciliations=[{id:'r',userId:'u',accountId:'a',balanceCents:0n,referenceDate:'2026-11-01',sourceDescription:'Sintético',certainty:'confirmed'}];
 const report=monthlyFinancialReport(data,'2026-11','2026-12-07');expect(report).toMatchObject({cutoff:'2026-11-30',closedPeriod:true,recordedBalanceCents:12345n,reconciledAccounts:1,accountCount:1});expect(JSON.parse(monthlyReportJson(report)).recordedBalanceCents).toBe('12345');
 expect(monthlyFinancialReport(data,'2026-12','2026-12-07').closedPeriod).toBe(false);
 expect(monthlyFinancialReport(data,'2027-01','2026-12-07')).toMatchObject({cutoff:null,recordedBalanceCents:null,closedPeriod:false});
});


it('separa reembolsos classificados de receitas próprias sem alterar o resultado de caixa',()=>{
 const income=(id:string,categoryId:string,amountCents:bigint,extra:Partial<FinancialDataset['events'][number]>={}):FinancialDataset['events'][number]=>({id,userId:'u',accountId:'a',categoryId,kind:'income',source:'manual',status:'confirmed',certainty:'confirmed',description:'Sintético',amountCents,competenceDate:'2026-12-01',...extra});
 const events=[income('salary','salaryCat',100000n),income('refund','shared',3000n),income('reverse','shared',1000n,{reversesEventId:'refund'}),income('future','shared',2000n),income('expense','food',8000n,{kind:'expense'}),income('transfer','shared',9000n,{kind:'transfer'}),income('other','otherOwner',500n)];
 const data:FinancialDataset={...base,events,categories:[{id:'root',userId:'u',name:'Reembolsos',kind:'income'},{id:'shared',userId:'u',name:'Despesas compartilhadas',kind:'income',parentId:'root'},{id:'salaryCat',userId:'u',name:'Salário',kind:'income'},{id:'food',userId:'u',name:'Alimentação',kind:'expense'},{id:'otherOwner',userId:'other',name:'Reembolsos',kind:'income'}],settlements:events.map(e=>({id:'s'+e.id,userId:'u',eventId:e.id,amountCents:e.amountCents,paymentDate:e.id==='future'?'2026-12-10':'2026-12-01',settlementDate:e.id==='future'?'2026-12-10':'2026-12-01'}))};
 const report=monthlyFinancialReport(data,'2026-12','2026-12-07');
 expect(report).toMatchObject({reimbursementCents:2000n,incomeExcludingReimbursementsCents:100500n,expensesNetOfReimbursementsCents:6000n,cash:{incomeCents:102500n,expenseCents:8000n,resultCents:94500n}});
 expect(JSON.parse(monthlyReportJson(report)).reimbursementCents).toBe('2000');
 expect(monthlyFinancialReport(data,'2027-01','2026-12-07').reimbursementCents).toBe(0n);
});

 it('histórico de investimentos mantém períodos sem conciliação desconhecidos',()=>{
 const data:FinancialDataset={...base,accounts:[{id:'investment',userId:'u',name:'Sintética',kind:'investment',availability:'reserved'}],events:[{id:'open',userId:'u',accountId:'investment',kind:'adjustment',source:'opening_balance',status:'confirmed',certainty:'confirmed',description:'Sintético',amountCents:10000n,competenceDate:'2026-12-01',adjustmentDirection:'increase'}],settlements:[{id:'settlement',userId:'u',eventId:'open',amountCents:10000n,paymentDate:'2026-12-01',settlementDate:'2026-12-01'}],postings:[{id:'posting',userId:'u',accountId:'investment',settlementId:'settlement',amountCents:10000n}],accountReconciliations:[{id:'ref',userId:'u',accountId:'investment',balanceCents:10000n,referenceDate:'2026-12-01',sourceDescription:'Sintética',certainty:'confirmed'}]};
 const rows=investmentHistory(data,'2026-12-15',3);expect(rows.map(r=>r.month)).toEqual(['2026-10','2026-11','2026-12']);expect(rows.slice(0,2).every(r=>r.totalCents===null)).toBe(true);expect(rows[2]?.totalCents).toBe(10000n);expect(rows[2]?.cutoff).toBe('2026-12-15');
 });
