import {liabilityPosition,paymentCapacity,appendAllocation,type LiabilityRecord} from './liabilities';
import {confirmedBankRefunds} from './bank-refunds';
import {invoiceDescription,words,containsPhrase} from '../application/keyword-rules';
import type {LocalFinancialState} from './models';
export function invoiceOptions(records:LiabilityRecord[],state:LocalFinancialState,owner:string,eventId:string,today:string){
 const event=state.events.find(e=>e.id===eventId&&e.userId===owner),position=liabilityPosition(records,state,today);
 const used=position.used.get(eventId)??0n;
 const available=event?paymentCapacity(state,eventId,today)-used:0n;
 if(!event||!invoiceDescription(event.description)||available<=0n||position.invalid.length||[...confirmedBankRefunds(state).values()].some(e=>e.id===eventId))return {available:0n,options:[] as ReturnType<typeof liabilityPosition>['dues']};
 const options=position.dues.filter(d=>d.kind==='card'&&!d.superseded&&d.remainingCents>0n&&!records.some(r=>r.kind==='allocation'&&r.eventId===eventId&&r.target===d.id));
 const account=state.accounts.find(a=>a.id===event.accountId&&a.userId===owner);
 return {available,options:options.sort((a,b)=>{
  const score=(d:typeof a)=>{const n=words(d.name);return (containsPhrase(event.description,n)||account&&words(account.name)===n?100:0)+(Math.abs(Date.parse(event.competenceDate)-Date.parse(d.date))<=7*86400000?10:0)+(d.remainingCents===available?5:0);};
  return score(b)-score(a)||a.date.localeCompare(b.date);
 })};
}
export function confirmInvoiceAllocation(records:LiabilityRecord[],state:LocalFinancialState,owner:string,eventId:string,target:string,amount:bigint,today:string,id:string){
 const current=invoiceOptions(records,state,owner,eventId,today),due=current.options.find(d=>d.id===target);
 if(!due||amount<=0n||amount>current.available||amount>due.remainingCents)throw new Error('Fatura ou pagamento indisponível. Atualize e confira os valores.');
 return appendAllocation(records,state,today,{id,kind:'allocation',target,eventId,amountCents:amount.toString()});
}
