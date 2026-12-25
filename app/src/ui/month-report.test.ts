import {describe,expect,it} from 'vitest';
import {monthReport,previousMonth} from './month-report';
import type {LocalFinancialState} from '../domain';

const event=(id:string,kind:'income'|'expense',categoryId?:string,reversesEventId?:string)=>({id,kind,categoryId,reversesEventId});
const paid=(eventId:string,settlementDate:string,amountCents:bigint)=>({eventId,settlementDate,amountCents});
const state={
  categories:[{id:'food',name:'Alimentação'},{id:'delivery',name:'Delivery',parentId:'food'},{id:'bus',name:'Transporte'}],
  events:[event('a','expense','delivery'),event('b','expense','bus'),event('c','expense','food'),event('d','expense'),event('r','expense','delivery','a'),event('s','income')],
  settlements:[paid('a','2026-12-03',5000n),paid('r','2026-12-04',1000n),paid('b','2026-11-05',3000n),paid('c','2026-11-30',9000n),paid('d','2026-12-10',700n),paid('s','2026-12-01',20000n)],
} as unknown as LocalFinancialState;

describe('relatório do mês',()=>{
  it('volta um mês, inclusive na virada do ano',()=>{expect(previousMonth('2027-01')).toBe('2026-12');});
  it('mês em andamento compara os mesmos dias, soma subcategorias e desconta estornos',()=>{
    const report=monthReport(state,'2026-12','2026-12-20');
    expect(report.cash.expenseCents).toBe(4700n);
    expect(report.previous.expenseCents).toBe(3000n);
    expect(report.rows.map(r=>[r.name,r.now,r.before])).toEqual([['Alimentação',4000n,0n],['Sem categoria',700n,0n],['Transporte',0n,3000n]]);
    expect(report.rise?.name).toBe('Alimentação');expect(report.fall?.name).toBe('Transporte');
    expect(report.rows.reduce((n,r)=>n+r.now,0n)).toBe(report.cash.expenseCents);
  });
  it('mês encerrado compara o mês inteiro',()=>{
    const report=monthReport(state,'2026-11','2026-12-20');
    expect([report.partial,report.day,report.beforeDay,report.cash.expenseCents]).toEqual([false,30,31,12000n]);
  });
});
