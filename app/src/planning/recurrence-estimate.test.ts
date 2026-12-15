import {expect,it} from 'vitest';
import {emptyPlan,type PlannedRecurrence} from './model';
import {estimateMonthlyObligations} from './recurrence-estimate';
const entry=(id:string,cents:number|null,extra:Partial<PlannedRecurrence>={}):PlannedRecurrence=>({id,name:id,cents,direction:'expense',frequency:'monthly',customIntervalDays:null,dueDay:null,necessity:null,status:'active',categoryId:null,shared:false,...extra});
it('estima seis meses completos sem inventar vencimento ou incluir rascunhos',()=>{
 const plan={...emptyPlan('synthetic'),recurrences:[entry('A',3210),entry('B',1400),entry('C',650),entry('D',2000,{dueDay:10}),entry('draft',500,{status:'draft'}),entry('paused',700,{status:'paused'}),entry('income',800,{direction:'income'}),entry('annual',12000,{frequency:'annual'})]};
 const before=structuredClone(plan);
 const result=estimateMonthlyObligations(plan);
 expect(result).toMatchObject({monthlyCents:7260n,totalCents:43560n,knownCents:12000n,unknownCents:31560n,unknownCount:3,excludedCount:1});
 expect(result.rows.map(r=>r.id)).toEqual(['A','B','C','D']);
 expect(result.rows[0]?.dueDay).toBeNull();expect(plan).toEqual(before);
});
it('mantém vazio como zero conhecido e não soma valor desconhecido',()=>{
 expect(estimateMonthlyObligations(emptyPlan('synthetic')).totalCents).toBe(0n);
 expect(estimateMonthlyObligations({recurrences:[entry('unknown',null)]}).excludedCount).toBe(1);
 expect(()=>estimateMonthlyObligations(emptyPlan('synthetic'),0)).toThrow();
});
