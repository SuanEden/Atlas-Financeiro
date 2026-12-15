import type {FinancialPlan} from './model';
import {forecastPeriodMonths,isCompleteForecastMonth,type DatePeriod} from '../domain';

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

/** Manual recurrences have no settlement; partial months with no due day are unplaced. */
export function estimateObligationsForPeriod(plan:Pick<FinancialPlan,'recurrences'>,period:DatePeriod){
 const months=forecastPeriodMonths(period);
 const baseline=estimateMonthlyObligations(plan,1);
 let unplacedCount=0;
 const rows=baseline.rows.map(row=>{
   let occurrences=0;
   for(const month of months){
     if(isCompleteForecastMonth(month,period)){occurrences++;continue;}
     if(row.dueDay===null){unplacedCount++;continue;}
     const last=new Date(month+'-01T12:00:00Z');last.setUTCMonth(last.getUTCMonth()+1,0);
     const due=month+'-'+String(Math.min(row.dueDay,last.getUTCDate())).padStart(2,'0');
     if(due>=period.start&&due<=period.end)occurrences++;
   }
   return {...row,projectedCents:row.monthlyCents*BigInt(occurrences)};
 });
 const knownCents=rows.filter(row=>row.dueDay!==null).reduce((n,row)=>n+row.projectedCents,0n);
 const unknownCents=rows.filter(row=>row.dueDay===null).reduce((n,row)=>n+row.projectedCents,0n);
 return {...baseline,months:months.length,rows,knownCents,unknownCents,totalCents:knownCents+unknownCents,unplacedCount};
}
