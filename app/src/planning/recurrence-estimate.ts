import type {FinancialPlan} from './model';

/** Full-month scenario; manual registry is not ledger or a payment schedule.
 * No date, settlement, or deduplication against bank entries is inferred. */
export function estimateMonthlyObligations(plan:Pick<FinancialPlan,'recurrences'>,months=6){
 if(!Number.isInteger(months)||months<1||months>24)throw new RangeError('Horizonte inválido.');
 const active=plan.recurrences.filter(r=>r.status==='active'&&r.direction==='expense');
 const rows=active.filter(r=>r.frequency==='monthly'&&r.cents!==null).map(r=>({
  id:r.id,name:r.name,necessity:r.necessity,dueDay:r.dueDay,monthlyCents:BigInt(r.cents!),projectedCents:BigInt(r.cents!)*BigInt(months)
 }));
 const monthlyCents=rows.reduce((sum,r)=>sum+r.monthlyCents,0n);
 const knownCents=rows.filter(r=>r.dueDay!==null).reduce((sum,r)=>sum+r.projectedCents,0n);
 const unknownCents=rows.filter(r=>r.dueDay===null).reduce((sum,r)=>sum+r.projectedCents,0n);
 return {months,rows,monthlyCents,knownCents,unknownCents,totalCents:knownCents+unknownCents,unknownCount:rows.filter(r=>r.dueDay===null).length,excludedCount:active.length-rows.length};
}
