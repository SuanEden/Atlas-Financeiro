import {confirmedBankRefunds} from './bank-refunds';
import {calculateAccountBalance,calculateCashTotals,calculateFinancialForecast,getAccountReconciliation} from './calculations';
import {monthPeriod,expenseCommitments} from './decision';
import {addMonths} from './recurrence';
import {assertIsoDate} from './validation';
import {liabilityPosition,goalProgress,type LiabilityRecord,type Goal} from './liabilities';
import type {FinancialDataset} from './models';
import {isReimbursementCategory} from './reimbursements';

export function monthlyCashProjection(data:FinancialDataset,today:string,months=6,scenario={incomeReduction:0,expenseIncrease:0}){
 assertIsoDate(today);
 if(!Number.isInteger(months)||months<1||months>24)throw new RangeError('Horizonte inválido.');
 for(const n of Object.values(scenario))if(!Number.isInteger(n)||n<0||n>100)throw new RangeError('Percentual inválido.');
 const accounts=data.accounts.filter(a=>a.availability==='free'&&a.kind!=='investment'&&a.kind!=='transport');
 const ids=new Set(accounts.map(a=>a.id)),events=new Map(data.events.map(e=>[e.id,e]));
 const complete=accounts.length>0&&accounts.every(a=>{const r=getAccountReconciliation(data,a.id);return r?.certainty==='confirmed'&&r.referenceDate<=today;});
 const initial=accounts.reduce((s,a)=>s+calculateAccountBalance(data,a.id,today),0n);
 const start=today.slice(0,7);
 const items=calculateFinancialForecast(data,start,months).items.filter(i=>i.amountBasis==='cash'&&ids.has(events.get(i.eventId)?.accountId??''));
 const overdue=expenseCommitments(data,{start:today,end:today},today,true).filter(i=>i.date<today&&ids.has(i.accountId)).reduce((s,i)=>s+i.amountCents,0n);
 const olderOverdue=expenseCommitments(data,{start:today,end:today},today,true).filter(i=>i.date<start+'-01'&&ids.has(i.accountId)).reduce((s,i)=>s+i.amountCents,0n);
 // The forecast already contains planned items of this month, including past
 // due dates. Add only earlier-month commitments that it cannot contain.
 const included=new Set(items.filter(i=>i.source==='planned').map(i=>i.eventId));
 const additionalOverdue=expenseCommitments(data,{start:today,end:today},today,true).filter(i=>ids.has(i.accountId)&&!included.has(i.eventId)&&!events.get(i.eventId)?.recurrenceJson&&i.date<=today).reduce((s,i)=>s+i.amountCents,0n);
 let balance=initial;
 const rows=Array.from({length:months},(_,index)=>{
  const month=addMonths(start,index),current=items.filter(i=>i.month===month);
  const income=current.filter(i=>i.kind==='income'&&(!i.date||i.date>=today)).reduce((s,i)=>s+i.amountCents,0n)*BigInt(100-scenario.incomeReduction)/100n;
  const expense=(current.filter(i=>i.kind==='expense').reduce((s,i)=>s+i.amountCents,0n)+(index===0?additionalOverdue:0n))*BigInt(100+scenario.expenseIncrease)/100n;
  balance+=income-expense;
  return {month,incomeCents:income,expenseCents:expense,netCents:income-expense,balanceCents:complete?balance:null};
 });
 return {complete,initialCents:complete?initial:null,overdueCents:overdue,olderOverdueCents:olderOverdue,rows,firstNegativeMonth:rows.find(r=>r.balanceCents!==null&&r.balanceCents<0n)?.month??null};
}
export function financialAlerts(data:FinancialDataset,records:LiabilityRecord[],today:string,days=7){
 assertIsoDate(today);if(!Number.isInteger(days)||days<0||days>90)throw new RangeError('Prazo inválido.');
 const end=new Date(today+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+days);const through=end.toISOString().slice(0,10);
 const events=new Map(data.events.map(e=>[e.id,e]));
 const commitments=expenseCommitments(data,{start:today,end:through},today,true).map((i,index)=>({id:i.eventId+':'+i.date+':'+index,kind:'cash' as const,name:events.get(i.eventId)?.description??'Despesa',date:i.date,amountCents:i.amountCents}));
 const position=liabilityPosition(records,data,today);
 const obligations=position.dues.filter(d=>d.remainingCents>0n&&d.date<=through&&!d.superseded).map(d=>({id:d.id,kind:'liability' as const,name:d.name,date:d.date,amountCents:d.remainingCents}));
 const goals=records.filter((r):r is Goal=>r.kind==='goal').filter(g=>g.due<=through).flatMap(g=>{const p=goalProgress(records,g,today);return p.remaining>0n?[{id:g.id,kind:'goal' as const,name:g.name,date:g.due,amountCents:p.remaining}]:[];});
 return {through,invalidLiabilities:position.invalid.length,items:[...commitments,...obligations,...goals].sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name))};
}
export function investmentOverview(data:FinancialDataset,today:string,month:string){
 assertIsoDate(today);const period=monthPeriod(month);
 const accounts=data.accounts.filter(a=>a.kind==='investment');
 const ids=new Set(accounts.map(a=>a.id));
 const events=new Map(data.events.map(e=>[e.id,e]));
 const settlements=new Map(data.settlements.filter(s=>s.settlementDate>=period.start&&s.settlementDate<=period.end&&s.settlementDate<=today).map(s=>[s.id,s]));
 let deposits=0n,withdrawals=0n,adjustments=0n,other=0n;
 const externalTransfers=new Map<string,bigint>();
 for(const p of data.postings){
  if(!ids.has(p.accountId))continue;const s=settlements.get(p.settlementId);const e=s?events.get(s.eventId):undefined;if(!e)continue;
  if(e.kind==='transfer')externalTransfers.set(p.settlementId,(externalTransfers.get(p.settlementId)??0n)+p.amountCents);
  else if(e.kind==='adjustment'&&e.source!=='opening_balance')adjustments+=p.amountCents;
  else if(e.kind==='income'||e.kind==='expense')other+=p.amountCents;
 }
 for(const n of externalTransfers.values())if(n>0n)deposits+=n;else withdrawals-=n;
 const rows=accounts.map(a=>{const r=getAccountReconciliation(data,a.id);return {id:a.id,name:a.name,confirmed:r?.certainty==='confirmed'&&r.referenceDate<=today,balance:calculateAccountBalance(data,a.id,today)};});
 const complete=rows.length>0&&rows.every(r=>r.confirmed);
 const total=complete?rows.reduce((s,r)=>s+r.balance,0n):null;
 return {rows,totalCents:total,depositsCents:deposits,withdrawalsCents:withdrawals,adjustmentsCents:adjustments,otherCents:other};
}
/** Historical ledger balance, not market return. Unknown references remain null. */
export function investmentHistory(data:FinancialDataset,today:string,months=6){
 assertIsoDate(today);
 if(!Number.isInteger(months)||months<1||months>24)throw new RangeError('Horizonte inválido.');
 return Array.from({length:months},(_,i)=>{
  const month=addMonths(today.slice(0,7),i-months+1),end=monthPeriod(month).end;
  const cutoff=end<today?end:today;
  return {month,cutoff,...investmentOverview(data,cutoff,month)};
 });
}
export function monthlyFinancialReport(data:FinancialDataset,month:string,today:string){
 assertIsoDate(today);
 const period=monthPeriod(month);
 const end=period.end<today?period.end:today;
 const cash=end<period.start?{incomeCents:0n,expenseCents:0n,resultCents:0n}:calculateCashTotals(data,{start:period.start,end});
 const events=new Map(data.events.map(e=>[e.id,e]));
 const groups=new Map<string,{name:string;incomeCents:bigint;expenseCents:bigint}>();
 const refunds=confirmedBankRefunds(data);
 let reimbursementCents=0n,bankRefundCents=0n;
 for(const s of data.settlements){
  if(s.settlementDate<period.start||s.settlementDate>end)continue;
  const e=events.get(s.eventId);if(!e||(e.kind!=='income'&&e.kind!=='expense'))continue;
  const key=e.categoryId??'uncategorized',row=groups.get(key)??{name:data.categories.find(c=>c.id===key)?.name??'Sem categoria',incomeCents:0n,expenseCents:0n};
  const n=s.amountCents*(e.reversesEventId?-1n:1n);if(e.kind==='income'){row.incomeCents+=n;if(refunds.has(e.id)){bankRefundCents+=n;reimbursementCents+=n;}else if(isReimbursementCategory(data.categories,e.categoryId,e.userId))reimbursementCents+=n;}else row.expenseCents+=n;groups.set(key,row);
 }
 const elapsed=end>=period.start;
 // Historical values are reconstructed from current ledger, not a frozen snapshot.
 // Do not claim completeness when the account has no confirmed reference by the cutoff.
 const reconciled=elapsed?data.accounts.filter(a=>{const r=getAccountReconciliation(data,a.id);return r?.certainty==='confirmed'&&r.referenceDate<=end;}):[];
 const complete=elapsed&&data.accounts.length>0&&reconciled.length===data.accounts.length;
 const investments=elapsed?investmentOverview(data,end,month):null;
 return {period,cash,reimbursementCents,bankRefundCents,incomeExcludingReimbursementsCents:cash.incomeCents-reimbursementCents,expensesNetOfReimbursementsCents:cash.expenseCents-reimbursementCents,groups:[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')),cutoff:elapsed?end:null,closedPeriod:period.end<today,reconciledAccounts:reconciled.length,accountCount:data.accounts.length,recordedBalanceCents:complete?data.accounts.reduce((sum,a)=>sum+calculateAccountBalance(data,a.id,end),0n):null,investmentBalanceCents:investments?.totalCents??null,investmentDepositsCents:investments?.depositsCents??0n,investmentWithdrawalsCents:investments?.withdrawalsCents??0n};
}
export function financialReportCsv(report:ReturnType<typeof monthlyFinancialReport>){
 const escape=(s:string)=>'"'+(/^[\s]*[=+\-@\t\r]/.test(s)?"'"+s:s).replace(/"/g,'""')+'"';
 const decimal=(n:bigint)=>{const abs=n<0n?-n:n;return (n<0n?'-':'')+(abs/100n).toString()+','+(abs%100n).toString().padStart(2,'0');};
 return '\ufeffCategoria;Receitas (R$);Despesas (R$);Resultado (R$)\r\n'+[...report.groups,{name:'TOTAL',incomeCents:report.cash.incomeCents,expenseCents:report.cash.expenseCents}].map(r=>[escape(r.name),decimal(r.incomeCents),decimal(r.expenseCents),decimal(r.incomeCents-r.expenseCents)].join(';')).join('\r\n');
}

/** Portable month-end report, not a backup or locked ledger. Monetary values are exact decimal cent strings. */
export function monthlyReportJson(report:ReturnType<typeof monthlyFinancialReport>){return JSON.stringify({format:'atlas-financeiro-monthly-report',version:1,...report},(_key,value)=>typeof value==='bigint'?value.toString():value,2);}
