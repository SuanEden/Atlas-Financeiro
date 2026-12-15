import {assertIsoDate} from '../domain';
export interface ConnectedCard{
 id:string;bank:string;name:string;brand:string|null;lastFour:string|null;limitCents:bigint|null;availableCents:bigint|null;balanceCents:bigint|null;closingDate:string|null;dueDate:string|null;updatedAt:string|null;status:string|null;
}
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const label=(v:unknown):string|null=>typeof v==='string'&&v.trim()?v.trim().slice(0,120):null;
function cents(v:unknown):bigint|null{
 if(typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>999999999.99)return null;
 const scaled=v*100,rounded=Math.round(scaled);
 if(Math.abs(scaled-rounded)>0.0001||!Number.isSafeInteger(rounded))return null;
 return BigInt(rounded);
}
function date(v:unknown):string|null{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(v))return null;
 const d=v.slice(0,10);try{assertIsoDate(d);return d;}catch{return null;}
}
/** Read-only bank snapshots: no financial events, invented limits, or inferred due dates. */
export function connectedCards(payload:unknown,bank:string,itemId:string):{cards:ConnectedCard[];partial:boolean}{
 const body=obj(payload);if(!Array.isArray(body.results))throw new Error('Resposta bancária inválida.');
 const cards=new Map<string,ConnectedCard>();
 let partial=typeof body.totalPages==='number'&&body.totalPages>1;
 for(const value of body.results){
  const r=obj(value);
  if(r.type!=='CREDIT'&&r.subtype!=='CREDIT_CARD')continue;
  if(r.type!==undefined&&r.type!=='CREDIT'){partial=true;continue;}
  if(typeof r.id!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.id)||r.itemId!==itemId){partial=true;continue;}
  if(r.currencyCode!=='BRL'){partial=true;continue;}
  const credit=obj(r.creditData);
  const number=typeof r.number==='string'?r.number.match(/(?:^|[xX* •-])([0-9]{4})$/)?.[1]??null:null;
  const updatedAt=typeof r.updatedAt==='string'&&Number.isFinite(Date.parse(r.updatedAt))?r.updatedAt:null;
  const card:ConnectedCard={id:r.id,bank,name:label(r.name)??label(r.marketingName)??'Cartão de crédito',brand:label(credit.brand),lastFour:number,limitCents:cents(credit.creditLimit),availableCents:cents(credit.availableCreditLimit),balanceCents:cents(r.balance),closingDate:date(credit.balanceCloseDate),dueDate:date(credit.balanceDueDate),updatedAt,status:label(credit.status)};
  if(cards.has(card.id)){partial=true;continue;}
  cards.set(card.id,card);
 }
 return {cards:[...cards.values()],partial};
}

/** Bank reports are informational. Unknown and credit balances are not debt. */
export function summarizeReportedCardBalances(cards:readonly ConnectedCard[],partial=false){
 const unique=new Map(cards.map(card=>[card.id,card]));
 const reported=[...unique.values()].filter(card=>card.balanceCents!==null);
 const positiveCents=reported.reduce((n,card)=>n+(card.balanceCents!>0n?card.balanceCents!:0n),0n);
 const creditCents=reported.reduce((n,card)=>n+(card.balanceCents!<0n?-card.balanceCents!:0n),0n);
 return {positiveCents,creditCents,unknownCount:unique.size-reported.length,complete:!partial&&unique.size===cards.length&&reported.length===unique.size};
}
