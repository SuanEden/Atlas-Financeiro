import {calculateAccountBalance,calculateFinancialForecast,getAccountReconciliation} from './calculations';
import {assertIsoDate} from './validation';
import {addMonths} from './recurrence';
import type {FinancialDataset,DatePeriod} from './models';
const positive=(n:bigint)=>n>0n?n:0n;
export function monthPeriod(month:string):DatePeriod{
 const start=month+'-01';assertIsoDate(start);
 const end=new Date(addMonths(month,1)+'-01T12:00:00Z');end.setUTCDate(end.getUTCDate()-1);
 return {start,end:end.toISOString().slice(0,10)};
}
type Commitment={eventId:string;accountId:string;categoryId?:string;date:string;amountCents:bigint};
export function expenseCommitments(data:FinancialDataset,period:DatePeriod,asOf:string,includeOverdue=false):Commitment[]{
 assertIsoDate(period.start);assertIsoDate(period.end);assertIsoDate(asOf);
 if(period.start>period.end)throw new RangeError('Período inválido.');
 const superseded=new Set(data.events.flatMap(e=>[e.reversesEventId,e.replacesEventId].filter((id):id is string=>id!==undefined)));
 const expenses=data.events.filter(e=>e.kind==='expense'&&e.status!=='cancelled'&&!e.reversesEventId&&!superseded.has(e.id));
 const byId=new Map(expenses.map(e=>[e.id,e]));
 const paid=new Map<string,bigint>();
 for(const s of data.settlements)if(s.settlementDate<=asOf)paid.set(s.eventId,(paid.get(s.eventId)??0n)+s.amountCents);
 const within=(date:string)=>date<=period.end&&(includeOverdue||date>=period.start);
 const result:Commitment[]=[];
 for(const e of expenses){
  if(e.recurrenceJson!==undefined)continue;
  const date=e.dueDate??e.competenceDate;
  const amount=positive(e.amountCents-(paid.get(e.id)??0n));
  if(amount>0n&&within(date))result.push({eventId:e.id,accountId:e.accountId,...(e.categoryId?{categoryId:e.categoryId}:{}),date,amountCents:amount});
 }
 const start=period.start.slice(0,7),end=period.end.slice(0,7);
 const months=(Number(end.slice(0,4))-Number(start.slice(0,4)))*12+Number(end.slice(5))-Number(start.slice(5))+1;
 for(const item of calculateFinancialForecast(data,start,months).items){
  if(item.kind!=='expense'||item.source!=='recurrence')continue;
  const e=byId.get(item.eventId);if(!e)continue;
  const date=item.date??item.month+'-01';
  if(within(date))result.push({eventId:e.id,accountId:e.accountId,...(e.categoryId?{categoryId:e.categoryId}:{}),date,amountCents:item.amountCents});
 }
 return result;
}
export function calculateSafeSpend(data:FinancialDataset,today:string){
 assertIsoDate(today);
 const period=monthPeriod(today.slice(0,7));
 const commitments=expenseCommitments(data,period,today,true);
 const immediate=data.accounts.filter(a=>a.availability==='free'&&a.kind!=='investment'&&a.kind!=='transport');
 const confirmed=(id:string)=>{const r=getAccountReconciliation(data,id);return r?.certainty==='confirmed'&&r.referenceDate<=today;};
 const available=immediate.filter(a=>confirmed(a.id)).reduce((sum,a)=>sum+calculateAccountBalance(data,a.id,today),0n);
 const complete=immediate.length>0&&immediate.every(a=>confirmed(a.id));
 const totals=new Map<string,bigint>();
 for(const item of commitments)totals.set(item.accountId,(totals.get(item.accountId)??0n)+item.amountCents);
 let reservedCoverage=0n;
 for(const a of data.accounts){
  if(a.availability!=='reserved'||a.kind==='investment'||a.kind==='transport'||!confirmed(a.id))continue;
  const due=totals.get(a.id)??0n,balance=positive(calculateAccountBalance(data,a.id,today));
  reservedCoverage+=balance<due?balance:due;
 }
 const committed=commitments.reduce((sum,item)=>sum+item.amountCents,0n),uncovered=committed-reservedCoverage;
 return {asOf:today,through:period.end,complete,availableCents:available,committedCents:committed,reservedCoverageCents:reservedCoverage,uncoveredCents:uncovered,safeCents:complete?positive(available-uncovered):undefined,shortfallCents:complete?positive(uncovered-available):undefined};
}
export function categoryTreeIds(data:FinancialDataset,categoryId:string){
 const ids=new Set([categoryId]);let changed=true;
 while(changed){changed=false;for(const c of data.categories)if(c.parentId&&ids.has(c.parentId)&&!ids.has(c.id)){ids.add(c.id);changed=true;}}
 return ids;
}
export function calculateBudgetUsage(data:FinancialDataset,month:string,categoryId:string,today:string){
 const period=monthPeriod(month),ids=categoryTreeIds(data,categoryId);
 const events=new Map(data.events.map(e=>[e.id,e]));let spent=0n;
 for(const s of data.settlements){
  if(s.settlementDate<period.start||s.settlementDate>period.end||s.settlementDate>today)continue;
  const e=events.get(s.eventId);
  if(e?.kind==='expense'&&e.categoryId&&ids.has(e.categoryId))spent+=s.amountCents*(e.reversesEventId?-1n:1n);
 }
 const pending=expenseCommitments(data,period,today).filter(e=>e.categoryId&&ids.has(e.categoryId)).reduce((sum,e)=>sum+e.amountCents,0n);
 return {spentCents:spent,pendingCents:pending};
}
