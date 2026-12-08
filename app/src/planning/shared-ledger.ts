import type {FinancialDataset,FinancialEvent} from '../domain';
import {isReimbursementCategory} from '../domain/reimbursements';
import type {SharedExpense} from './model';

/** Only fully settled, effective events belonging to the plan owner are eligible. */
export function sharedLedgerEvents(data:FinancialDataset,owner:string,kind:'income'|'expense',today:string):FinancialEvent[]{
 const superseded=new Set(data.events.filter(e=>e.userId===owner).flatMap(e=>[e.replacesEventId,e.reversesEventId].filter((id):id is string=>id!==undefined)));
 const amounts=new Map<string,bigint>();
 for(const s of data.settlements)if(s.userId===owner&&s.settlementDate<=today)amounts.set(s.eventId,(amounts.get(s.eventId)??0n)+s.amountCents);
 return data.events.filter(e=>e.userId===owner&&e.kind===kind&&e.status==='confirmed'&&e.certainty==='confirmed'&&!e.reversesEventId&&!e.recurrenceJson&&!superseded.has(e.id)&&e.competenceDate<=today&&e.amountCents>0n&&amounts.get(e.id)===e.amountCents&&(kind==='expense'||isReimbursementCategory(data.categories,e.categoryId,owner))).sort((a,b)=>b.competenceDate.localeCompare(a.competenceDate));
}
export function sharedLedgerCheck(row:SharedExpense,expenses:readonly FinancialEvent[],refunds:readonly FinancialEvent[]){
 const invalidExpense=!!row.linkedExpenseId&&!expenses.some(e=>e.id===row.linkedExpenseId&&e.amountCents===BigInt(row.totalCents));
 let verifiedCents=0n,invalidCount=0;
 for(const c of row.contributions)if(!c.canceledAt&&c.linkedEventId){
  if(refunds.some(e=>e.id===c.linkedEventId&&e.amountCents===BigInt(c.cents)))verifiedCents+=BigInt(c.cents);else invalidCount++;
 }
 return {invalidExpense,verifiedCents,invalidCount};
}
/** Equal split of third-party share, with leftover centavos assigned in participant order.
 * Carried credit belongs to the group; never allocate it arbitrarily to a person. */
export function equalParticipantShares(row:SharedExpense){
 if((!row.equalSplit&&!row.participantShares)||!row.participants.length)return [];
 const total=BigInt(row.totalCents)-BigInt(row.personalCents),n=BigInt(row.participants.length);
 return row.participants.map((participant,index)=>{
  const expected=row.participantShares?BigInt(row.participantShares.find(s=>s.participant===participant)?.cents??0):total/n+(BigInt(index)<total%n?1n:0n);
  const received=row.contributions.filter(c=>c.participant===participant&&!c.canceledAt).reduce((sum,c)=>sum+BigInt(c.cents),0n);
  return {participant,expected,received,pending:expected>received?expected-received:0n};
 });
}
