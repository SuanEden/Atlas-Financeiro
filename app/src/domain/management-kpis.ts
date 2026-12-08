import {calculateBudgetUsage,categoryTreeIds,expenseCommitments} from './decision';
import {monthlyFinancialReport} from './financial-insights';
import type {FinancialDataset} from './models';
export function budgetRemaining(data:FinancialDataset,month:string,today:string,history:readonly {categoryId:string;month:string;limitCents:string|null}[]){
 const latest=new Map(history.filter(r=>r.month===month).map(r=>[r.categoryId,r.limitCents]));
 const configured=[...latest].filter((r):r is [string,string]=>r[1]!==null);
 const valid=configured.filter(([id])=>data.categories.some(c=>c.id===id&&c.kind!=='income'));
 if(valid.length!==configured.length)return null;
 const roots=valid.filter(([id])=>!valid.some(([other])=>other!==id&&categoryTreeIds(data,other).has(id)));
 if(!roots.length)return null;
 let limit=0n,spent=0n;
 for(const [id,value] of roots){if(!/^[1-9]\d{0,10}$/.test(value))return null;limit+=BigInt(value);spent+=calculateBudgetUsage(data,month,id,today).spentCents;}
 return {limit,spent,remaining:limit-spent,excluded:valid.length-roots.length};
}
export function managementKpis(data:FinancialDataset,today:string){
 const month=today.slice(0,7),report=monthlyFinancialReport(data,month,today),end=new Date(today+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+7);const through=end.toISOString().slice(0,10);
 const income=report.incomeExcludingReimbursementsCents;
 const upcoming=expenseCommitments(data,{start:today,end:through},today,true);
 return {report,through,dueCents:upcoming.reduce((n,r)=>n+r.amountCents,0n),dueCount:upcoming.length,savingsBasisPoints:income>0n?report.cash.resultCents*10000n/income:null,expenseBasisPoints:income>0n?report.expensesNetOfReimbursementsCents*10000n/income:null};
}
export function percentLabel(n:bigint|null){if(n===null)return '—';const a=n<0n?-n:n;return (n<0n?'-':'')+(a/100n).toString()+','+(a%100n).toString().padStart(2,'0')+'%';}
