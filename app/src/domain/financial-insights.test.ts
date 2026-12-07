import {expect,it} from 'vitest';
import {monthlyCashProjection,financialReportCsv,monthlyFinancialReport,financialAlerts,investmentOverview,monthlyReportJson} from './financial-insights';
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
