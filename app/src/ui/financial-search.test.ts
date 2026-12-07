import {expect,it} from 'vitest';
import {searchRealizedCash} from './financial-search';
import type {FinancialDataset,FinancialEvent} from '../domain';
it('matches accents, account and merchant, filters settlement month and nets reversals',()=>{
 const original:FinancialEvent={id:'e1',userId:'owner',accountId:'a',categoryId:'c',kind:'expense',source:'manual',status:'confirmed',certainty:'confirmed',amountCents:1500n,description:'Uber viagem',competenceDate:'2026-11-30'};
 const data:FinancialDataset={accounts:[{id:'a',userId:'owner',name:'Conta digital',kind:'digital',availability:'free'}],categories:[{id:'c',userId:'owner',name:'Transporte',kind:'expense'}],events:[original,{...original,id:'e2',description:'Estorno',reversesEventId:'e1'},{...original,id:'e3',description:'Mercado'}],settlements:[{id:'s1',userId:'owner',eventId:'e1',amountCents:1500n,paymentDate:'2026-12-01',settlementDate:'2026-12-01'},{id:'s2',userId:'owner',eventId:'e2',amountCents:1500n,paymentDate:'2026-12-02',settlementDate:'2026-12-02'},{id:'s3',userId:'owner',eventId:'e3',amountCents:1500n,paymentDate:'2026-11-30',settlementDate:'2026-11-30'}],postings:[]};
 const p={start:'2026-12-01',end:'2026-12-31'};
 const r=searchRealizedCash(data,p,'Quanto gastei com Úber?');expect(r.rows).toHaveLength(2);expect(r.totals.expenseCents).toBe(0n);expect(r.kind).toBe('expense');
 expect(searchRealizedCash(data,p,'Conta digital').rows).toHaveLength(2);
 expect(searchRealizedCash(data,p,'Mercado').rows).toHaveLength(0);
});

it('preserva o cálculo líquido e limites inclusivos em mais de um mês',()=>{
 const event:FinancialEvent={id:'e1',userId:'owner',accountId:'a',kind:'expense',source:'manual',status:'confirmed',certainty:'confirmed',amountCents:100n,description:'Compra',competenceDate:'2026-10-15'};
 const dates=['2026-10-31','2026-11-01','2026-12-31','2027-01-01'];
 const data:FinancialDataset={accounts:[{id:'a',userId:'owner',name:'Conta',kind:'digital',availability:'free'}],categories:[],events:dates.map((d,i)=>({...event,id:'e'+i,competenceDate:d})),settlements:dates.map((d,i)=>({id:'s'+i,userId:'owner',eventId:'e'+i,amountCents:100n,paymentDate:d,settlementDate:d})),postings:[]};
 const result=searchRealizedCash(data,{start:'2026-11-01',end:'2026-12-31'},'Compra');
 expect(result.rows).toHaveLength(2);expect(result.totals.expenseCents).toBe(200n);
});
