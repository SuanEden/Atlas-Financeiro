import {describe,expect,it} from 'vitest';
import {spendingAlerts} from './SpendingAlert';
import type {LocalFinancialState} from '../domain';

const state=(rows:[string,string,bigint][])=>({categories:[{id:'food',name:'Alimentação'}],
  events:rows.map(([category],i)=>({id:'e'+i,kind:'expense',categoryId:category})),
  settlements:rows.map(([,date,amountCents],i)=>({id:'s'+i,eventId:'e'+i,amountCents,settlementDate:date}))}) as unknown as LocalFinancialState;

describe('aviso de gasto alto',()=>{
  it('compara os mesmos dias do mês passado',()=>{
    expect(spendingAlerts(state([['food','2026-11-05',20000n],['food','2026-11-28',90000n],['food','2026-12-05',30000n]]),'2026-12-10'))
      .toEqual([{id:'food',name:'Alimentação',now:30000n,before:20000n,percent:50}]);
  });
  it('não avisa sem base, com alta pequena ou sem categoria',()=>{
    expect(spendingAlerts(state([['food','2026-12-05',30000n]]),'2026-12-10')).toEqual([]);
    expect(spendingAlerts(state([['food','2026-11-05',10000n],['food','2026-12-05',14000n]]),'2026-12-10')).toEqual([]);
    expect(spendingAlerts(state([['','2026-11-05',10000n],['','2026-12-05',90000n]]),'2026-12-10')).toEqual([]);
  });
});
