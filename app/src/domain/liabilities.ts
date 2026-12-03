import {assertEntityId,assertIsoDate} from './validation';
import {assertEntryAmount,splitInstallments} from './money';
import {addMonths} from './recurrence';
import type {FinancialDataset} from './models';

export type Debt={id:string;kind:'debt';name:string;originalCents:string;balanceCents:string;chargesCents:string;firstDue:string;installments:number};
export type Card={id:string;kind:'card';name:string;limitCents:string;closingDay:number;dueDay:number};
export type Purchase={id:string;kind:'purchase';cardId:string;name:string;amountCents:string;date:string;firstDue:string;installments:number};
export type Allocation={id:string;kind:'allocation';target:string;eventId:string;amountCents:string};
export type LiabilityRecord=Debt|Card|Purchase|Allocation;
export type LiabilityDue={id:string;name:string;groupId:string;date:string;amountCents:bigint;kind:'debt'|'card'};
const money=(v:unknown,zero=false)=>{if(typeof v!=='string'||! /^(0|[1-9]\d{0,10})$/.test(v))throw new Error('Valor inválido.');const n=BigInt(v);if(n!==0n||!zero)assertEntryAmount(n);return n;};
function name(v:unknown):asserts v is string{if(typeof v!=='string'||!v.trim()||v.length>120)throw new Error('Informe um nome válido.');}
function day(v:unknown):asserts v is number{if(typeof v!=='number'||!Number.isInteger(v)||v<1||v>31)throw new Error('Dia inválido.');}
function count(v:unknown):asserts v is number{if(typeof v!=='number'||!Number.isInteger(v)||v<1||v>120)throw new Error('Informe de 1 a 120 parcelas.');}
function fields(v:object,expected:string){if(Object.keys(v).sort().join(',')!==expected.split(',').sort().join(','))throw new Error('Campos desconhecidos ou ausentes.');}
export function validateLiabilities(value:unknown):LiabilityRecord[]{
 if(!Array.isArray(value)||value.length>10000)throw new Error('Histórico de obrigações inválido.');
 const seen=new Set<string>(),cards=new Set<string>();const result:LiabilityRecord[]=[];
 for(const item of value as unknown[]){
  if(!item||typeof item!=='object')throw new Error('Registro inválido.');
  const r=item as Record<string,unknown>;assertEntityId(r.id);if(seen.has(r.id))throw new Error('Identificador repetido.');seen.add(r.id);
  switch(r.kind){
   case 'debt':fields(r,'id,kind,name,originalCents,balanceCents,chargesCents,firstDue,installments');name(r.name);money(r.originalCents);const balance=money(r.balanceCents);const charges=money(r.chargesCents,true);assertIsoDate(r.firstDue);count(r.installments);assertEntryAmount(balance+charges);splitInstallments(balance+charges,r.installments);break;
   case 'card':fields(r,'id,kind,name,limitCents,closingDay,dueDay');name(r.name);money(r.limitCents);day(r.closingDay);day(r.dueDay);cards.add(r.id);break;
   case 'purchase':fields(r,'id,kind,cardId,name,amountCents,date,firstDue,installments');assertEntityId(r.cardId);if(!cards.has(r.cardId))throw new Error('Cartão não encontrado.');name(r.name);assertIsoDate(r.date);assertIsoDate(r.firstDue);if(r.firstDue<r.date)throw new Error('Vencimento anterior à compra.');count(r.installments);splitInstallments(money(r.amountCents),r.installments);break;
   case 'allocation':fields(r,'id,kind,target,eventId,amountCents');assertEntityId(r.eventId);if(typeof r.target!=='string'||!liabilityDues(result).some(d=>d.id===r.target))throw new Error('Obrigação não encontrada.');money(r.amountCents);if(result.some(x=>x.kind==='allocation'&&x.eventId===r.eventId&&x.target===r.target))throw new Error('Vínculo repetido.');break;
   default:throw new Error('Tipo inválido.');
  }
  result.push(r as unknown as LiabilityRecord);
 }
 return result;
}
export function dueDate(month:string,dayOfMonth:number){
 day(dayOfMonth);assertIsoDate(month+'-01');const y=Number(month.slice(0,4)),m=Number(month.slice(5));
 const last=new Date(Date.UTC(y,m,0)).getUTCDate();return month+'-'+String(Math.min(last,dayOfMonth)).padStart(2,'0');
}
/** Estimated cycle. The user can override the first actual invoice due date. */
export function firstCardDue(card:Card,purchaseDate:string){
 assertIsoDate(purchaseDate);let closeMonth=purchaseDate.slice(0,7);
 if(purchaseDate>=dueDate(closeMonth,card.closingDay))closeMonth=addMonths(closeMonth,1);
 return dueDate(card.dueDay<=card.closingDay?addMonths(closeMonth,1):closeMonth,card.dueDay);
}
export function liabilityDues(records:LiabilityRecord[]):LiabilityDue[]{
 const dues:LiabilityDue[]=[];
 for(const r of records){
  if(r.kind!=='purchase'&&r.kind!=='debt')continue;
  const total=r.kind==='debt'?BigInt(r.balanceCents)+BigInt(r.chargesCents):BigInt(r.amountCents);
  const installments=splitInstallments(total,r.installments);
  installments.forEach((amountCents,i)=>{
   const card=r.kind==='purchase'?records.find((c):c is Card=>c.kind==='card'&&c.id===r.cardId):undefined;
   const date=i===0?r.firstDue:dueDate(addMonths(r.firstDue.slice(0,7),i),card?.dueDay??Number(r.firstDue.slice(8)));
   if(r.kind==='debt')dues.push({id:r.id+':'+i,groupId:r.id,name:r.name,date,amountCents,kind:'debt'});
   else{
    // Aggregate all purchases with the same card and invoice date.
    const id=r.cardId+':'+date,existing=dues.find(d=>d.id===id);
    if(existing)existing.amountCents+=amountCents;
    else dues.push({id,groupId:r.cardId,name:records.find((c):c is Card=>c.kind==='card'&&c.id===r.cardId)?.name??'Cartão',date,amountCents,kind:'card'});
   }
  });
 }
 return dues.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
export function paymentCapacity(data:FinancialDataset,eventId:string,today:string){
 const e=data.events.find(e=>e.id===eventId);
 if(!e||e.kind!=='expense'||e.status!=='confirmed'||e.reversesEventId||e.recurrenceJson||data.events.some(x=>x.reversesEventId===e.id||x.replacesEventId===e.id))return 0n;
 return data.settlements.filter(s=>s.eventId===eventId&&s.settlementDate<=today).reduce((sum,s)=>sum+s.amountCents,0n);
}
export function liabilityPosition(records:LiabilityRecord[],data:FinancialDataset,today:string){
 const used=new Map<string,bigint>(),paid=new Map<string,bigint>();const invalid:string[]=[];
 for(const a of records){
  if(a.kind!=='allocation')continue;
  const capacity=paymentCapacity(data,a.eventId,today),amount=BigInt(a.amountCents),prior=used.get(a.eventId)??0n;
  if(prior+amount>capacity){invalid.push(a.id);continue;}
  used.set(a.eventId,prior+amount);paid.set(a.target,(paid.get(a.target)??0n)+amount);
 }
 const dues=liabilityDues(records).map(d=>{const applied=paid.get(d.id)??0n;return {...d,paidCents:applied,remainingCents:d.amountCents>applied?d.amountCents-applied:0n,overpaid:applied>d.amountCents};});
 return {dues,used,invalid,totalCents:dues.reduce((s,d)=>s+d.remainingCents,0n),overdueCents:dues.filter(d=>d.date<today).reduce((s,d)=>s+d.remainingCents,0n)};
}
export function appendAllocation(records:LiabilityRecord[],data:FinancialDataset,today:string,allocation:Allocation){
 const p=liabilityPosition(records,data,today),due=p.dues.find(d=>d.id===allocation.target),amount=money(allocation.amountCents);
 if(!due||amount>due.remainingCents)throw new Error('Valor excede o saldo da obrigação.');
 if((p.used.get(allocation.eventId)??0n)+amount>paymentCapacity(data,allocation.eventId,today))throw new Error('Valor excede o pagamento realizado ainda não vinculado.');
 return validateLiabilities([...records,allocation]);
}
