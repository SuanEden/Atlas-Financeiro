import type {FinancialDataset,FinancialEvent} from './models';
export type BankRefundLink={refundId:string;expenseId:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function validateBankRefundLinks(value:unknown):BankRefundLink[]{
 if(!Array.isArray(value)||value.length>10000)throw new Error('Vínculos de estorno inválidos.');
 const seen=new Set<string>();
 for(const r of value){if(!r||typeof r!=='object'||Object.keys(r).sort().join(',')!=='expenseId,refundId'||typeof r.refundId!=='string'||typeof r.expenseId!=='string'||!uuid.test(r.refundId)||!uuid.test(r.expenseId)||r.refundId===r.expenseId||seen.has(r.refundId))throw new Error('Vínculos de estorno inválidos.');seen.add(r.refundId);}
 return value as BankRefundLink[];
}
export function looksLikeBankRefund(e:FinancialEvent){
 return e.kind==='income'&&e.source!=='opening_balance'&&!e.reversesEventId&&!e.recurrenceJson&&e.status==='confirmed'&&/\b(estorno|refund|devolu[cç][aã]o)\b/i.test(e.description);
}
function active(data:FinancialDataset,e:FinancialEvent){
 return e.status==='confirmed'&&e.certainty==='confirmed'&&!e.reversesEventId&&!e.recurrenceJson&&e.source!=='opening_balance'&&!data.events.some(x=>x.reversesEventId===e.id||x.replacesEventId===e.id);
}
function settled(data:FinancialDataset,e:FinancialEvent){
 return e.amountCents>0n&&data.settlements.filter(s=>s.eventId===e.id&&s.userId===e.userId).reduce((n,s)=>n+s.amountCents,0n)===e.amountCents;
}
function matches(data:FinancialDataset,refund:FinancialEvent,expense:FinancialEvent){
 if(!looksLikeBankRefund(refund)||expense.kind!=='expense'||refund.userId!==expense.userId||refund.accountId!==expense.accountId||refund.amountCents>expense.amountCents||!active(data,refund)||!active(data,expense)||!settled(data,refund)||!settled(data,expense))return false;
 const r=Date.parse(refund.competenceDate+'T00:00:00Z'),d=Date.parse(expense.competenceDate+'T00:00:00Z');
 return Number.isFinite(r)&&Number.isFinite(d)&&r>=d&&r-d<=90*86400000;
}
/** Only explicit, still-valid links affect the net report. Never create postings. */
export function confirmedBankRefunds(data:FinancialDataset){
 const map = new Map<string, FinancialEvent>();
 const totals = new Map<string, bigint>();
 const events = new Map(data.events.map(event => [event.id, event]));
 for (const row of data.bankRefundLinks ?? []) {
  const refund = events.get(row.refundId);
  const expense = events.get(row.expenseId);
  if (!refund || !expense || map.has(refund.id) || !matches(data, refund, expense)) continue;
  const total = (totals.get(expense.id) ?? 0n) + refund.amountCents;
  if (total > expense.amountCents) continue;
  map.set(refund.id, expense);
  totals.set(expense.id, total);
 }
 return map;
}
export function bankRefundCandidates(data:FinancialDataset,owner:string,refundId:string,links:readonly BankRefundLink[]){
 const refund=data.events.find(e=>e.id===refundId&&e.userId===owner);
 if(!refund||links.some(r=>r.refundId===refundId))return [];
 const totals = new Map<string, bigint>();
 const events = new Map(data.events.map(event => [event.id, event]));
 for (const [creditId, expense] of confirmedBankRefunds({...data, bankRefundLinks: [...links]})) {
  totals.set(expense.id, (totals.get(expense.id) ?? 0n) + events.get(creditId)!.amountCents);
 }
 return data.events.filter(expense => matches(data, refund, expense) &&
  (totals.get(expense.id) ?? 0n) + refund.amountCents <= expense.amountCents
 ).sort((a,b) => b.competenceDate.localeCompare(a.competenceDate) || a.id.localeCompare(b.id));
}
export function addBankRefundLink(data:FinancialDataset,owner:string,links:readonly BankRefundLink[],refundId:string,expenseId:string){
 if(!bankRefundCandidates(data,owner,refundId,links).some(e=>e.id===expenseId))throw new Error('A compra e o crédito não são mais elegíveis. Confira os lançamentos.');
 return validateBankRefundLinks([...links,{refundId,expenseId}]);
}
export function bankRefundsInPeriod(data:FinancialDataset,start:string,end:string){
 const links=confirmedBankRefunds(data);
 return data.settlements.filter(s=>links.has(s.eventId)&&s.settlementDate>=start&&s.settlementDate<=end).reduce((n,s)=>n+s.amountCents,0n);
}
