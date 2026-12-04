import {assertIsoDate,type FinancialDataset} from '../domain';
type Payment={id:string;date:string;amountCents:bigint;valueType:string|null};
export type ConnectedBill={id:string;dueDate:string;totalCents:bigint;closingDate:string|null;minimumCents:bigint|null;payments:Payment[]};
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
function day(value:unknown){if(typeof value!=='string')return null;const d=value.slice(0,10);try{assertIsoDate(d);return d;}catch{return null;}}
function cents(v:unknown){if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>999999999.99)return null;const n=Math.round(v*100);return Number.isSafeInteger(n)&&Math.abs(v*100-n)<0.0001?BigInt(n):null;}
export function parseConnectedBills(payload:unknown){
 const body=obj(payload);
 if(!Array.isArray(body.results)||!Number.isInteger(body.totalPages)||typeof body.totalPages!=='number'||body.totalPages<0)throw new Error('Resposta de faturas inválida.');
 const bills:ConnectedBill[]=[];const seen=new Set<string>();let partial=false;
 for(const item of body.results){const r=obj(item),id=r.id,dueDate=day(r.dueDate),totalCents=cents(r.totalAmount);
  if(typeof id!=='string'||!id||seen.has(id)||!dueDate||totalCents===null||r.totalAmountCurrencyCode!=='BRL'){partial=true;continue;}
  seen.add(id);const payments:Payment[]=[];const ids=new Set<string>();
  if(!Array.isArray(r.payments))partial=true;
  for(const item of Array.isArray(r.payments)?r.payments:[]){const p=obj(item),date=day(p.paymentDate),amountCents=cents(p.amount);
   if(typeof p.id!=='string'||!p.id||ids.has(p.id)||!date||amountCents===null||amountCents===0n||p.currencyCode!=='BRL'){partial=true;continue;}
   ids.add(p.id);payments.push({id:p.id,date,amountCents,valueType:typeof p.valueType==='string'?p.valueType:null});
  }
  bills.push({id,dueDate,totalCents,closingDate:day(r.billClosingDate),minimumCents:cents(r.minimumPaymentAmount),payments});
 }
 return {bills,partial,totalPages:body.totalPages};
}
export async function loadConnectedBills(read:(page:number)=>Promise<unknown>){
 const bills=new Map<string,ConnectedBill>();let partial=false;let pages=1;
 for(let i=1;i<=pages;i++){const result=parseConnectedBills(await read(i));if(i===1){pages=Math.min(30,result.totalPages);if(result.totalPages>30)partial=true;}else if(result.totalPages!==pages)partial=true;
  partial=partial||result.partial;for(const bill of result.bills){if(bills.has(bill.id)){partial=true;continue;}bills.set(bill.id,bill);}
 }
 return {bills:[...bills.values()].sort((a,b)=>b.dueDate.localeCompare(a.dueDate)),partial};
}
/** A bank-reported payment is not evidence that the bill containing it is settled:
 * providers can report payments from the preceding cycle. Match the cash event only.
 */
export function suggestConnectedBillPayment(payment:Payment,bank:string,data:FinancialDataset){
 const normalized=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const name=normalized(bank);
 const reversed=new Set(data.events.flatMap(e=>[e.reversesEventId,e.replacesEventId].filter(Boolean)));
 const matches=data.events.filter(e=>e.kind==='expense'&&e.status==='confirmed'&&!e.reversesEventId&&!reversed.has(e.id)&&!e.recurrenceJson&&e.amountCents===payment.amountCents&&/\b(fatura|cartao)\b/.test(normalized(e.description))&&name.length>=3&&(' '+normalized(e.description)+' ').includes(' '+name+' ')&&data.settlements.some(s=>s.eventId===e.id&&s.userId===e.userId&&s.amountCents===payment.amountCents&&(s.paymentDate===payment.date||s.settlementDate===payment.date)));
 return matches.length===1?matches[0]:undefined;
}
