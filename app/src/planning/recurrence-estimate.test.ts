import {expect,it} from 'vitest';
import {emptyPlan,type PlannedRecurrence} from './model';
import {estimateMonthlyObligations,estimateObligationsForPeriod} from './recurrence-estimate';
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

it('recalcula o mesmo cadastro para horizontes de 3 e 12 meses, sem alterar a origem',()=>{
 const recurrences=[entry('known',2345,{dueDay:10}),entry('unknown',100)];
 for(const months of [1,3,6,12,24]){
  const result=estimateMonthlyObligations({recurrences},months);
  expect(result.months).toBe(months);
  expect(result.knownCents).toBe(2345n*BigInt(months));
  expect(result.unknownCents).toBe(100n*BigInt(months));
  expect(result.totalCents).toBe(2445n*BigInt(months));
 }
});

it('usa dias conhecidos no recorte e não inventa o dia ausente',()=>{
 const plan={recurrences:[entry('known',1000,{dueDay:31}),entry('unknown',2000)]};
 expect(estimateObligationsForPeriod(plan,{start:'2028-02-29',end:'2028-02-29'})).toMatchObject({knownCents:1000n,unknownCents:0n,totalCents:1000n,unplacedCount:1});
 expect(estimateObligationsForPeriod(plan,{start:'2028-02-01',end:'2028-02-29'}).totalCents).toBe(3000n);
});
