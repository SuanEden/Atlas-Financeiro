import {assertEntityId,assertIsoDate} from './validation';
import {assertEntryAmount,splitInstallments} from './money';
import {addMonths} from './recurrence';
import {expenseCommitments,monthPeriod} from './decision';
import type {FinancialDataset} from './models';

export type Debt={id:string;kind:'debt';name:string;originalCents:string;balanceCents:string;chargesCents:string;firstDue:string;installments:number};
export type Card={id:string;kind:'card';name:string;limitCents:string;closingDay:number;dueDay:number};
export type Purchase={id:string;kind:'purchase';cardId:string;name:string;amountCents:string;date:string;firstDue:string;installments:number;dueDay?:number};
export type CardSettingsRecord={id:string;kind:'card_settings';cardId:string;name:string;limitCents:string;closingDay:number;dueDay:number;archived:boolean};
export type Allocation={id:string;kind:'allocation';target:string;eventId:string;amountCents:string};
export type Renegotiation={id:string;kind:'renegotiation';debtId:string;previousId:string|null;previousCents:string;totalCents:string;firstDue:string;installments:number;date:string;reason:string};
export type Goal={id:string;kind:'goal';name:string;targetCents:string;due:string;date:string};
export type GoalContribution={id:string;kind:'goal_contribution';goalId:string;amountCents:string;date:string};
export type LiabilityRecord=Debt|Card|Purchase|CardSettingsRecord|Allocation|Renegotiation|Goal|GoalContribution;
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
   case 'card_settings':fields(r,'id,kind,cardId,name,limitCents,closingDay,dueDay,archived');assertEntityId(r.cardId);if(!cards.has(r.cardId))throw new Error('Cartão não encontrado.');name(r.name);money(r.limitCents);day(r.closingDay);day(r.dueDay);if(typeof r.archived!=='boolean')throw new Error('Estado de arquivamento inválido.');break;
   case 'purchase':fields(r,'id,kind,cardId,name,amountCents,date,firstDue,installments'+(Object.hasOwn(r,'dueDay')?',dueDay':''));if(Object.hasOwn(r,'dueDay'))day(r.dueDay);assertEntityId(r.cardId);if(!cards.has(r.cardId))throw new Error('Cartão não encontrado.');name(r.name);assertIsoDate(r.date);assertIsoDate(r.firstDue);if(r.firstDue<r.date)throw new Error('Vencimento anterior à compra.');count(r.installments);splitInstallments(money(r.amountCents),r.installments);break;
   case 'allocation':fields(r,'id,kind,target,eventId,amountCents');assertEntityId(r.eventId);if(typeof r.target!=='string'||!liabilityDues(result).some(d=>d.id===r.target))throw new Error('Obrigação não encontrada.');money(r.amountCents);if(result.some(x=>x.kind==='allocation'&&x.eventId===r.eventId&&x.target===r.target))throw new Error('Vínculo repetido.');break;
   case 'renegotiation':{
    fields(r,'id,kind,debtId,previousId,previousCents,totalCents,firstDue,installments,date,reason');
    assertEntityId(r.debtId);
    if(!result.some(x=>x.kind==='debt'&&x.id===r.debtId))throw new Error('Dívida não encontrada.');
    const prior=[...result].reverse().find((x):x is Renegotiation=>x.kind==='renegotiation'&&x.debtId===r.debtId);
    if(r.previousId!==(prior?.id??null))throw new Error('Acordo anterior divergente.');
    money(r.previousCents);const agreed=money(r.totalCents);assertIsoDate(r.firstDue);assertIsoDate(r.date);if(r.firstDue<r.date||prior&&r.date<prior.date)throw new Error('Data do acordo inválida.');
    count(r.installments);splitInstallments(agreed,r.installments);name(r.reason);break;
   }
   case 'goal':fields(r,'id,kind,name,targetCents,due,date');name(r.name);money(r.targetCents);assertIsoDate(r.due);assertIsoDate(r.date);if(r.due<r.date)throw new Error('Prazo anterior ao cadastro.');break;
   case 'goal_contribution':{
    fields(r,'id,kind,goalId,amountCents,date');assertEntityId(r.goalId);const goal=result.find((x):x is Goal=>x.kind==='goal'&&x.id===r.goalId);
    if(!goal)throw new Error('Meta não encontrada.');assertIsoDate(r.date);if(r.date<goal.date)throw new Error('Aporte anterior à meta.');money(r.amountCents);break;
   }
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
  if(r.kind!=='purchase'&&r.kind!=='debt'&&r.kind!=='renegotiation')continue;
  const total=r.kind==='debt'?BigInt(r.balanceCents)+BigInt(r.chargesCents):r.kind==='renegotiation'?BigInt(r.totalCents):BigInt(r.amountCents);
  const installments=splitInstallments(total,r.installments);
  installments.forEach((amountCents,i)=>{
   const card=r.kind==='purchase'?records.find((c):c is Card=>c.kind==='card'&&c.id===r.cardId):undefined;
   const date=i===0?r.firstDue:dueDate(addMonths(r.firstDue.slice(0,7),i),(r.kind==='purchase'?r.dueDay:undefined)??card?.dueDay??Number(r.firstDue.slice(8)));
   if(r.kind==='debt')dues.push({id:r.id+':'+i,groupId:r.id,name:r.name,date,amountCents,kind:'debt'});
   else if(r.kind==='renegotiation')dues.push({id:r.id+':'+i,groupId:r.debtId,name:records.find((c):c is Debt=>c.kind==='debt'&&c.id===r.debtId)?.name??'Dívida',date,amountCents,kind:'debt'});
   else{
    // Aggregate all purchases with the same card and invoice date.
    const id=r.cardId+':'+date,existing=dues.find(d=>d.id===id);
    if(existing)existing.amountCents+=amountCents;
    else {const settings=[...records].reverse().find((x):x is CardSettingsRecord=>x.kind==='card_settings'&&x.cardId===r.cardId);dues.push({id,groupId:r.cardId,name:settings?.name??card?.name??'Cartão',date,amountCents,kind:'card'});}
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
 const all=liabilityDues(records),byId=new Map(all.map(d=>[d.id,d]));
 const agreementIds=new Set(records.filter(r=>r.kind==='renegotiation').map(r=>r.id));
 const activeAgreements=new Set<string>(),superseded=new Set<string>(),last=new Map<string,string>();
 const isVisible=(id:string)=>!agreementIds.has(id.split(':')[0]!)||activeAgreements.has(id.split(':')[0]!);
 const remainder=(d:LiabilityDue)=>{const p=paid.get(d.id)??0n;return superseded.has(d.id)||p>=d.amountCents?0n:d.amountCents-p;};
 for(const a of records){
  if(a.kind==='renegotiation'){
   const current=all.filter(d=>d.groupId===a.debtId&&isVisible(d.id)&&!superseded.has(d.id));
   const outstanding=current.reduce((sum,d)=>sum+remainder(d),0n);
   if((last.get(a.debtId)??null)!==a.previousId||outstanding!==BigInt(a.previousCents)||outstanding<=0n){invalid.push(a.id);continue;}
   for(const due of current)if(remainder(due)>0n)superseded.add(due.id);
   activeAgreements.add(a.id);last.set(a.debtId,a.id);continue;
  }
  if(a.kind!=='allocation')continue;
  const due=byId.get(a.target),capacity=paymentCapacity(data,a.eventId,today),amount=BigInt(a.amountCents),prior=used.get(a.eventId)??0n;
  if(!due||!isVisible(due.id)||superseded.has(due.id)||amount>remainder(due)||prior+amount>capacity){invalid.push(a.id);continue;}
  used.set(a.eventId,prior+amount);paid.set(a.target,(paid.get(a.target)??0n)+amount);
 }
 const dues=all.filter(d=>isVisible(d.id)).map(d=>{const applied=paid.get(d.id)??0n;return {...d,paidCents:applied,remainingCents:remainder(d),overpaid:applied>d.amountCents,superseded:superseded.has(d.id)};});
 return {dues,used,invalid,totalCents:dues.reduce((s,d)=>s+d.remainingCents,0n),overdueCents:dues.filter(d=>d.date<today).reduce((s,d)=>s+d.remainingCents,0n)};
}
/** The same manual obligations, grouped without adding a second source.
 * Cash forecasts can contain the same bill and are not a second debt. */
export function commitmentPosition(records:LiabilityRecord[],data:FinancialDataset,today:string,month=today.slice(0,7),months=1){
 if(!Number.isInteger(months)||months<1||months>24)throw new RangeError('Horizonte inválido.');
 const position=liabilityPosition(records,data,today),end=addMonths(month,months-1);
 const startPeriod=monthPeriod(month),endPeriod=monthPeriod(end);
 const period={start:startPeriod.start,end:endPeriod.end};
 const slice=(kind?:LiabilityDue['kind'])=>{
  const dues=position.dues.filter(d=>kind===undefined||d.kind===kind);
  const active=dues.filter(d=>!d.superseded);
  const sum=(rows:typeof active)=>rows.reduce((n,row)=>n+row.remainingCents,0n);
  const selected=active.filter(d=>d.date>=period.start&&d.date<=period.end);
  return {dues,totalCents:sum(active),overdueCents:sum(active.filter(d=>d.date<today)),selectedCents:sum(selected),selectedPaidCents:selected.reduce((n,d)=>n+d.paidCents,0n)};
 };
 const cashRows=expenseCommitments(data,period,today);
 const cashCents=cashRows.reduce((n,row)=>n+row.amountCents,0n),manual=slice();
 return {position,period,cashCents,manual,cards:slice('card'),debts:slice('debt'),
  // Never assume independence: a positive amount in each register can be the same obligation.
  combinedCents:position.invalid.length?null:cashCents===0n?manual.selectedCents:manual.selectedCents===0n?cashCents:null};
}
export function appendAllocation(records:LiabilityRecord[],data:FinancialDataset,today:string,allocation:Allocation){
 const p=liabilityPosition(records,data,today),due=p.dues.find(d=>d.id===allocation.target),amount=money(allocation.amountCents);
 if(!due||amount>due.remainingCents)throw new Error('Valor excede o saldo da obrigação.');
 if((p.used.get(allocation.eventId)??0n)+amount>paymentCapacity(data,allocation.eventId,today))throw new Error('Valor excede o pagamento realizado ainda não vinculado.');
 return validateLiabilities([...records,allocation]);
}

/** Replaces only the open obligations; historical installments and actual payments remain immutable. */
export function appendRenegotiation(records:LiabilityRecord[],data:FinancialDataset,today:string,agreement:Renegotiation){
 const position=liabilityPosition(records,data,today);
 if(position.invalid.length)throw new Error('Revise os vínculos ou acordos divergentes antes de renegociar.');
 if(agreement.date!==today)throw new Error('Registre o acordo com a data de hoje.');
 const remaining=position.dues.filter(d=>d.groupId===agreement.debtId&&d.kind==='debt').reduce((sum,d)=>sum+d.remainingCents,0n);
 if(remaining<=0n||remaining!==BigInt(agreement.previousCents))throw new Error('O saldo mudou. Confira o valor em aberto antes de confirmar.');
 return validateLiabilities([...records,agreement]);
}
/** Applies an actual settled expense to the earliest future installments, atomically. */
export function appendAdvance(records:LiabilityRecord[],data:FinancialDataset,today:string,input:{groupId:string;eventId:string;amountCents:string},makeId=()=>crypto.randomUUID()):LiabilityRecord[]{
 let left=money(input.amountCents),next=records;
 const position=liabilityPosition(records,data,today);
 if(position.invalid.length)throw new Error('Revise os vínculos ou acordos divergentes antes de antecipar.');
 const dues=position.dues.filter(d=>d.groupId===input.groupId&&d.date>today&&d.remainingCents>0n&&!records.some(r=>r.kind==='allocation'&&r.target===d.id&&r.eventId===input.eventId));
 if(left>dues.reduce((sum,d)=>sum+d.remainingCents,0n)||left>paymentCapacity(data,input.eventId,today)-(position.used.get(input.eventId)??0n))throw new Error('Valor superior às parcelas futuras disponíveis ou ao pagamento não vinculado.');
 for(const due of dues){if(left===0n)break;const amount=left<due.remainingCents?left:due.remainingCents;next=appendAllocation(next,data,today,{id:makeId(),kind:'allocation',target:due.id,eventId:input.eventId,amountCents:amount.toString()});left-=amount;}
 if(left!==0n)throw new Error('Antecipação incompleta.');
 return next;
}
export function goalProgress(records:LiabilityRecord[],goal:Goal,today:string){
 const target=BigInt(goal.targetCents),saved=records.filter((r):r is GoalContribution=>r.kind==='goal_contribution'&&r.goalId===goal.id&&r.date<=today).reduce((sum,r)=>sum+BigInt(r.amountCents),0n);
 const remaining=saved>=target?0n:target-saved;
 const months=goal.due<today?0:Math.max(1,(Number(goal.due.slice(0,4))-Number(today.slice(0,4)))*12+Number(goal.due.slice(5,7))-Number(today.slice(5,7))+1);
 return {saved,remaining,percent:Number((saved>=target?target:saved)*100n/target),monthly:months>0?(remaining+BigInt(months)-1n)/BigInt(months):null,overdue:goal.due<today&&remaining>0n};
}

/** Suggestions are never allocations. Only settled, unused cash capacity can be proposed. */
export function suggestInvoicePayments(records:LiabilityRecord[],data:FinancialDataset,today:string,ownerId:string){
 const position=liabilityPosition(records,data,today);
 if(position.invalid.length)return [];
 const suggestions:Array<{target:string;eventId:string;amountCents:bigint;description:string;date:string}>=[];
 const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const cards=records.filter((r):r is Card=>r.kind==='card').map(card=>{const settings=[...records].reverse().find((r):r is CardSettingsRecord=>r.kind==='card_settings'&&r.cardId===card.id);return settings?{...card,name:settings.name}:card;});
 for(const due of position.dues){
  if(due.kind!=='card'||due.remainingCents<=0n||due.superseded)continue;
  const card=cards.find(c=>c.id===due.groupId);
  if(!card)continue;
  const cardName=normalize(card.name);
  for(const e of data.events){
   if(e.userId!==ownerId||e.kind!=='expense'||e.status!=='confirmed')continue;
   if(records.some(r=>r.kind==='allocation'&&r.target===due.id&&r.eventId===e.id))continue;
   const available=paymentCapacity(data,e.id,today)-(position.used.get(e.id)??0n);
   if(available<=0n||available!==due.remainingCents)continue;
   const label=normalize(e.description);
   if(!/\b(fatura|cartao)\b/.test(label))continue;
   if(cardName.length<3||!(' '+label+' ').includes(' '+cardName+' '))continue;
   const dates=data.settlements.filter(s=>s.eventId===e.id&&s.userId===ownerId&&s.settlementDate<=today).map(s=>s.paymentDate);
   const date=dates.find(date=>Math.abs(Date.parse(date)-Date.parse(due.date))<=7*86400000);
   if(!date)continue;
   suggestions.push({target:due.id,eventId:e.id,amountCents:available,description:e.description,date});
  }
 }
 // Ambiguous equal-value payments require manual choice rather than a recommendation.
 return suggestions.filter(s=>suggestions.filter(x=>x.target===s.target).length===1&&suggestions.filter(x=>x.eventId===s.eventId).length===1);
}
