import {calculateBudgetUsage,categoryTreeIds,expenseCommitments,monthPeriod} from './decision';
import {monthlyFinancialReport} from './financial-insights';
import type {FinancialDataset} from './models';
import {calculateAccountBalance,getAccountReconciliation} from './calculations';
import {addMonths} from './recurrence';
import type {FinancialPlan} from '../planning/model';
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
 const monthlyPending=expenseCommitments(data,monthPeriod(month),today).reduce((sum,r)=>sum+r.amountCents,0n);
 return {report,through,dueCents:upcoming.reduce((n,r)=>n+r.amountCents,0n),dueCount:upcoming.length,monthlyPending,commitmentBasisPoints:income>0n?monthlyPending*10000n/income:null,savingsBasisPoints:income>0n?report.cash.resultCents*10000n/income:null,expenseBasisPoints:income>0n?report.expensesNetOfReimbursementsCents*10000n/income:null};
}
export function percentLabel(n:bigint|null){if(n===null)return '—';const a=n<0n?-n:n;return (n<0n?'-':'')+(a/100n).toString()+','+(a%100n).toString().padStart(2,'0')+'%';}

/** A prior full month is meaningful only when every realized expense has a necessity label. */
export function emergencyCoverage(data:FinancialDataset,plan:FinancialPlan,today:string){
 const emergency=plan.goals.filter(g=>g.status==='active'&&g.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('pt-BR')==='reserva de emergencia');
 if(emergency.length!==1)return {status:'goal' as const,monthsHundredths:null};
 const goal=emergency[0]!,allocations=goal.allocations.filter(a=>!a.canceledAt&&a.on<=today);
 const balances=new Map<string,bigint>();
 for(const g of plan.goals)for(const a of g.allocations)if(!a.canceledAt&&a.on<=today)balances.set(a.accountId,(balances.get(a.accountId)??0n)+BigInt(a.cents));
 for(const a of allocations){
  const account=data.accounts.find(x=>x.id===a.accountId&&x.userId===plan.ownerId);
  const r=account?getAccountReconciliation(data,account.id):undefined;
  const liquidity=plan.accountPreferences.find(p=>p.accountId===a.accountId)?.liquidity;
  if(!account||account.kind==='transport'||account.availability==='restricted'||liquidity==='restricted'||(account.kind==='investment'||account.kind==='other')&&liquidity!=='immediate'||r?.certainty!=='confirmed'||r.referenceDate>today||calculateAccountBalance(data,account.id,today)<(balances.get(account.id)??0n))return {status:'reconcile' as const,monthsHundredths:null};
 }
 const period=monthPeriod(addMonths(today.slice(0,7),-1)),events=new Map(data.events.map(e=>[e.id,e])),needs=new Map((plan.eventNecessities??[]).map(n=>[n.eventId,n.necessity]));
 let essential=0n;const totals=new Map<string,bigint>();
 for(const s of data.settlements){if(s.settlementDate<period.start||s.settlementDate>period.end||s.userId!==plan.ownerId)continue;const e=events.get(s.eventId);if(e?.kind!=='expense')continue;const id=e.reversesEventId??e.id;totals.set(id,(totals.get(id)??0n)+s.amountCents*(e.reversesEventId?-1n:1n));}
 for(const [id,amount] of totals){if(amount===0n)continue;const need=needs.get(id);if(!need)return {status:'classify' as const,monthsHundredths:null};if(need==='essential')essential+=amount;}
 if(essential<=0n)return {status:'expenses' as const,monthsHundredths:null};
 const reserve=allocations.reduce((n,a)=>n+BigInt(a.cents),0n);
 return {status:'ready' as const,monthsHundredths:reserve*100n/essential,essentialCents:essential,reserveCents:reserve};
}
