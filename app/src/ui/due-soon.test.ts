import {describe,expect,it} from 'vitest';
import {calendarLink,dueSoon} from './DueSoonCard';
import type {LocalFinancialState} from '../domain';

const state=(rows:[string,string][])=>({categories:[],accounts:[],settlements:[],
  events:rows.map(([description,dueDate],i)=>({id:'e'+i,userId:'u',kind:'expense',status:'planned',description,dueDate,competenceDate:dueDate,amountCents:1000n}))}) as unknown as LocalFinancialState;

describe('lembrete de vencimento',()=>{
  it('mostra atrasadas recentes e as dos próximos 7 dias',()=>{
    const rows=dueSoon(state([['Antiga','2026-10-01'],['Atrasada','2026-12-08'],['Hoje','2026-12-10'],['Perto','2026-12-17'],['Longe','2026-12-18']]),[],'2026-12-10');
    expect(rows.map(r=>[r.name,r.when])).toEqual([['Atrasada','atrasada desde 08/12'],['Hoje','vence hoje'],['Perto','vence em 17/12']]);
  });
  it('o link da agenda não leva nome nem valor',()=>{
    expect(calendarLink('2026-12-31')).toBe('https://calendar.google.com/calendar/render?action=TEMPLATE&text=Conferir%20vencimento%20no%20NEXO%20Bank&dates=20261231/20270101');
  });
});
