import {assertIsoDate,type FinancialDataset} from '../domain';
export type Payment={id:string;date:string;amountCents:bigint;valueType:string|null};
export type ConnectedBill={id:string;dueDate:string;totalCents:bigint|null;closingDate:string|null;minimumCents:bigint|null;payments:Payment[]};
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
function day(value:unknown){if(typeof value!=='string')return null;const d=value.slice(0,10);try{assertIsoDate(d);return d;}catch{return null;}}
function cents(v:unknown){if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>999999999.99)return null;const n=Math.round(v*100);return Number.isSafeInteger(n)&&Math.abs(v*100-n)<0.0001?BigInt(n):null;}
/* valor de fatura: o banco pode mandar fração de centavo ou negativo (saldo a favor); os dois são mostrados */
function billCents(v:unknown){return typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=999999999.99?BigInt(Math.round(v*100)):null;}
export function parseConnectedBills(payload:unknown){
 const body=obj(payload);
 if(!Array.isArray(body.results)||!Number.isInteger(body.totalPages)||typeof body.totalPages!=='number'||body.totalPages<0)throw new Error('Resposta de faturas inválida.');
 const bills:ConnectedBill[]=[];const seen=new Set<string>();let partial=false;const refused=new Set<string>();
 /* o cartão consultado já é em reais: moeda ausente não é outra moeda */
 const real=(code:unknown)=>code===undefined||code===null||code==='BRL';
 for(const item of body.results){const r=obj(item),id=r.id,dueDate=day(r.dueDate),totalCents=billCents(r.totalAmount);
  if(typeof id!=='string'||!id||seen.has(id)||!dueDate||!real(r.totalAmountCurrencyCode)){
   partial=true;refused.add(!dueDate?'sem data de vencimento':!real(r.totalAmountCurrencyCode)?'em outra moeda':'sem identificação própria');continue;}
  /* sem valor legível, a fatura continua na lista: o mês e os pagamentos ainda servem */
  if(totalCents===null){partial=true;refused.add(r.totalAmount===undefined||r.totalAmount===null?'valor não enviado pelo banco':typeof r.totalAmount!=='number'?'valor em formato de texto':'valor fora do limite');}
  seen.add(id);const payments:Payment[]=[];const ids=new Set<string>();
  if(!Array.isArray(r.payments))partial=true;
  for(const item of Array.isArray(r.payments)?r.payments:[]){const p=obj(item),date=day(p.paymentDate),amountCents=cents(p.amount);
   if(typeof p.id!=='string'||!p.id||ids.has(p.id)||!date||amountCents===null||amountCents===0n||!real(p.currencyCode)){partial=true;continue;}
   ids.add(p.id);payments.push({id:p.id,date,amountCents,valueType:typeof p.valueType==='string'?p.valueType:null});
  }
  bills.push({id,dueDate,totalCents,closingDate:day(r.billClosingDate),minimumCents:billCents(r.minimumPaymentAmount),payments});
 }
 return {bills,partial,refused:[...refused],totalPages:body.totalPages};
}
export async function loadConnectedBills(read:(page:number)=>Promise<unknown>){
 const bills=new Map<string,ConnectedBill>();let partial=false;let pages=1;const refused=new Set<string>();
 for(let i=1;i<=pages;i++){const result=parseConnectedBills(await read(i));if(i===1){pages=Math.min(30,result.totalPages);if(result.totalPages>30)partial=true;}else if(result.totalPages!==pages)partial=true;
  partial=partial||result.partial;for(const reason of result.refused)refused.add(reason);for(const bill of result.bills){if(bills.has(bill.id)){partial=true;continue;}bills.set(bill.id,bill);}
 }
 return {bills:[...bills.values()].sort((a,b)=>b.dueDate.localeCompare(a.dueDate)),partial,refused:[...refused]};
}
/** A bank-reported payment is not evidence that the bill containing it is settled:
 * providers can report payments from the preceding cycle. Match the cash event only.
 */
export function suggestConnectedBillPayment(payment:Payment,bank:string,data:FinancialDataset,onlyCard=false){
 const normalized=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const name=normalized(bank);
 const bankInEvent=(e:FinancialDataset['events'][number])=>(' '+normalized(e.description)+' ').includes(' '+name+' ')||(['pagamento de fatura','pagamento fatura','pagamento de cartao','pagamento cartao'].includes(normalized(e.description))&&data.accounts.some(a=>a.id===e.accountId&&a.userId===e.userId&&normalized(a.name)===name));
 const reversed=new Set(data.events.flatMap(e=>[e.reversesEventId,e.replacesEventId].filter(Boolean)));
 const matches=data.events.filter(e=>e.kind==='expense'&&e.status==='confirmed'&&!e.reversesEventId&&!reversed.has(e.id)&&!e.recurrenceJson&&e.amountCents===payment.amountCents&&/\b(fatura|cartao)\b/.test(normalized(e.description))&&(onlyCard||name.length>=3&&name!=='meupluggy'&&name!=='meu pluggy'&&bankInEvent(e))&&data.settlements.some(s=>s.eventId===e.id&&s.userId===e.userId&&s.amountCents===payment.amountCents&&(s.paymentDate===payment.date||s.settlementDate===payment.date)));
 return matches.length===1?matches[0]:undefined;
}

export type ConfirmedBillPayment={cardId:string;paymentId:string;eventId:string;date:string;amountCents:string};
const paymentKey=(scope:string)=>'atlas:card-payment-links:v1:'+scope;
export function validateConfirmedBillPayments(value:unknown):ConfirmedBillPayment[]{
 if(!Array.isArray(value)||value.length>10000)throw new Error('Histórico de pagamentos inválido.');
 const payments=new Set<string>(),events=new Set<string>();
 for(const row of value){if(!row||typeof row!=='object'||Object.keys(row).sort().join(',')!=='amountCents,cardId,date,eventId,paymentId'||!['cardId','paymentId','eventId'].every(k=>typeof row[k]==='string'&&row[k].trim().length>0&&row[k].length<=200)||typeof row.amountCents!=='string'||!/^[1-9][0-9]{0,10}$/.test(row.amountCents))throw new Error('Vínculo de pagamento inválido.');
  assertIsoDate(row.date);const id=JSON.stringify([row.cardId,row.paymentId]);if(payments.has(id)||events.has(row.eventId))throw new Error('Pagamento já vinculado.');payments.add(id);events.add(row.eventId);
 }
 return value as ConfirmedBillPayment[];
}
export function writeConfirmedBillPaymentsSnapshot(storage:Storage,scope:string,value:unknown){const next=validateConfirmedBillPayments(value);storage.setItem(paymentKey(scope),JSON.stringify(next));return next;}
export function readConfirmedBillPayments(storage:Storage,scope:string){return validateConfirmedBillPayments(JSON.parse(storage.getItem(paymentKey(scope))??'[]'));}
export function confirmBillPayment(storage:Storage,scope:string,cardId:string,payment:Payment,bank:string,data:FinancialDataset,eventId:string,onlyCard=false){
 const candidate=suggestConnectedBillPayment(payment,bank,data,onlyCard);
 if(candidate?.id!==eventId)throw new Error('A correspondência deixou de ser única ou válida.');
 const rows=readConfirmedBillPayments(storage,scope);
 const row:ConfirmedBillPayment={cardId,paymentId:payment.id,eventId,date:payment.date,amountCents:payment.amountCents.toString()};
 const existing=rows.find(r=>r.cardId===cardId&&r.paymentId===payment.id);
 if(existing&&existing.eventId===eventId&&existing.date===row.date&&existing.amountCents===row.amountCents)return rows;
 const next=validateConfirmedBillPayments([...rows,row]);storage.setItem(paymentKey(scope),JSON.stringify(next));return next;
}
export function removeBillPaymentLink(storage:Storage,scope:string,cardId:string,paymentId:string){
 const rows=readConfirmedBillPayments(storage,scope).filter(r=>r.cardId!==cardId||r.paymentId!==paymentId);storage.setItem(paymentKey(scope),JSON.stringify(rows));return rows;
}

/* Vínculo automático: só quando um único pagamento informado pelo banco aponta para um único lançamento.
   O que a pessoa desfez à mão não volta sozinho. */
export type ReportedPayment={cardId:string;bank:string;payment:Payment;onlyCard?:boolean};
/* "Pagamento recebido" na fatura do cartão: serve quando o banco não entrega as faturas detalhadas. */
export function statementPayments(rows:readonly {id:string;description:string;date:string;amountCents:bigint;category:string|null}[]):Payment[]{
 return rows.filter(r=>r.amountCents<0n&&(/^pagamento recebido\b/i.test(r.description)||r.category==='Credit card payment'))
  .map(r=>({id:'tx:'+r.id,date:r.date,amountCents:-r.amountCents,valueType:null}));
}
export function planAutoBillPayments(reported:readonly ReportedPayment[],links:readonly ConfirmedBillPayment[],dismissed:ReadonlySet<string>,data:FinancialDataset){
 const unique=new Map(reported.map(r=>[r.cardId+':'+r.payment.id,r]));
 const byEvent=new Map<string,ReportedPayment[]>();
 for(const row of unique.values()){const match=suggestConnectedBillPayment(row.payment,row.bank,data,row.onlyCard);if(match)byEvent.set(match.id,[...(byEvent.get(match.id)??[]),row]);}
 return [...byEvent].flatMap(([eventId,rows])=>{
  const row=rows[0]!,key=row.cardId+':'+row.payment.id;
  return rows.length>1||dismissed.has(key)||links.some(l=>l.eventId===eventId||l.cardId+':'+l.paymentId===key)?[]:[{...row,eventId}];
 });
}
const dismissedKey=(scope:string)=>'atlas:card-payment-dismissed:v1:'+scope;
export function readDismissedBillPayments(storage:Pick<Storage,'getItem'>,scope:string):Set<string>{
 const value:unknown=JSON.parse(storage.getItem(dismissedKey(scope))??'[]');
 return new Set(Array.isArray(value)?value.filter((v):v is string=>typeof v==='string'):[]);
}
export function dismissBillPayment(storage:Pick<Storage,'getItem'|'setItem'>,scope:string,cardId:string,paymentId:string){
 storage.setItem(dismissedKey(scope),JSON.stringify([...readDismissedBillPayments(storage,scope).add(cardId+':'+paymentId)].slice(-1000)));
}
