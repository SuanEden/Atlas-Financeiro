/* Baixa de conta fixa: o pagamento do banco é marcado, neste aparelho, como a ocorrência do mês
   de uma recorrência. Nenhum lançamento, saldo ou liquidação é alterado. */
import type {FinancialEvent,LocalFinancialState} from '../domain';
import {parseMonthlyRecurrenceRule} from '../domain/recurrence';
import {confirmedBankRefunds} from '../domain/bank-refunds';
import {canReclassify} from '../application/category-overrides';
import {containsPhrase,invoiceDescription,words} from '../application/keyword-rules';
import {activeEventIds} from './financial-view';

export type FixedBill={eventId:string;ruleId:string;month:string};
export type FixedBillData={links:FixedBill[];dismissed:string[]};
export const fixedBillsChanged='nexo:fixed-bills-changed';
const key=(scope:string)=>'nexo:fixed-bills:v1:'+scope;
export function readFixedBills(storage:Pick<Storage,'getItem'>,scope:string):FixedBillData{
  const value=JSON.parse(storage.getItem(key(scope))??'{"links":[],"dismissed":[]}') as Partial<FixedBillData>|null;
  if(!value||!Array.isArray(value.links)||!Array.isArray(value.dismissed)||value.links.some(l=>!l||typeof l.eventId!=='string'||typeof l.ruleId!=='string'||typeof l.month!=='string')||value.dismissed.some(id=>typeof id!=='string'))throw new Error('Marcações de contas fixas inválidas.');
  return {links:value.links,dismissed:value.dismissed};
}
export function writeFixedBills(storage:Pick<Storage,'setItem'>,scope:string,data:FixedBillData){storage.setItem(key(scope),JSON.stringify(data));}
export function dismissFixedBill(data:FixedBillData,eventId:string):FixedBillData{
  return {links:data.links.filter(l=>l.eventId!==eventId),dismissed:[...new Set([...data.dismissed,eventId])]};
}

const generic=new Set(['conta','pagamento','pagto','mensalidade','mensal','fatura','parcela','plano','servico','taxa','pix','boleto','debito']);
function sameName(description:string,name:string){
  if(containsPhrase(description,name))return true;
  const own=words(name).split(' ').filter(w=>w.length>=3&&!generic.has(w));
  return own.length>0&&own.every(w=>containsPhrase(description,w));
}
function rules(state:LocalFinancialState,owner:string,active:ReadonlySet<string>){
  return state.events.flatMap(e=>{
    if(e.userId!==owner||!active.has(e.id)||e.kind!=='expense'||e.status!=='planned'||e.recurrenceJson===undefined)return [];
    const rule=parseMonthlyRecurrenceRule(e.recurrenceJson);return rule?.status==='active'?[{event:e,rule}]:[];
  });
}
function paidExpense(state:LocalFinancialState,owner:string){
  const active=activeEventIds(state),refunded=new Set([...confirmedBankRefunds(state).values()].map(e=>e.id));
  const paid=new Map<string,bigint>();
  for(const s of state.settlements)if(s.userId===owner)paid.set(s.eventId,(paid.get(s.eventId)??0n)+s.amountCents);
  return (e:FinancialEvent)=>e.userId===owner&&active.has(e.id)&&e.kind==='expense'&&e.status==='confirmed'&&canReclassify(e)&&!e.recurrenceRuleId&&!refunded.has(e.id)&&e.amountCents>0n&&paid.get(e.id)===e.amountCents&&!invoiceDescription(e.description);
}
/** Mesmo nome e valor parecido (até 30%), ou mesmo valor, mesma conta e até 3 dias do vencimento.
    Só marca quando há um único pagamento para a conta e uma única conta para o pagamento. */
export function planFixedBills(state:LocalFinancialState,owner:string,data:FixedBillData):FixedBill[]{
  const active=activeEventIds(state),ok=paidExpense(state,owner);
  const taken=new Set([...data.dismissed,...data.links.map(l=>l.eventId)]);
  const covered=new Set(state.events.filter(e=>active.has(e.id)&&e.recurrenceRuleId).map(e=>e.recurrenceRuleId+':'+e.recurrenceMonth));
  for(const l of data.links)covered.add(l.ruleId+':'+l.month);
  const bills=rules(state,owner,active);
  const candidates=state.events.filter(e=>!taken.has(e.id)&&ok(e)).flatMap(e=>{
    const month=e.competenceDate.slice(0,7);
    return bills.filter(({event,rule})=>{
      if(month<rule.startMonth||month<rule.nextOccurrenceMonth||covered.has(event.id+':'+month)||(rule.firstOccurrence==='prorated_unknown'&&rule.firstOccurrenceMonth===month))return false;
      const distance=rule.dueDayOfMonth===undefined?undefined:Math.abs(Number(e.competenceDate.slice(8))-rule.dueDayOfMonth);
      const difference=e.amountCents>event.amountCents?e.amountCents-event.amountCents:event.amountCents-e.amountCents;
      if(sameName(e.description,event.description))return difference*10n<=event.amountCents*3n&&(distance===undefined||distance<=10);
      return difference===0n&&e.accountId===event.accountId&&distance!==undefined&&distance<=3;
    }).map(({event})=>({eventId:e.id,ruleId:event.id,month}));
  });
  return candidates.filter(c=>candidates.filter(o=>o.eventId===c.eventId).length===1&&candidates.filter(o=>o.ruleId===c.ruleId&&o.month===c.month).length===1);
}
/** Projeção para telas e previsões, nunca para gravação. */
export function projectFixedBills(state:LocalFinancialState,owner:string,links:readonly FixedBill[]):LocalFinancialState{
  if(!links.length)return state;
  const ok=paidExpense(state,owner),known=new Set(rules(state,owner,activeEventIds(state)).map(r=>r.event.id));
  const map=new Map(links.map(l=>[l.eventId,l]));
  return {...state,events:state.events.map(e=>{
    const link=map.get(e.id);
    return link&&known.has(link.ruleId)&&link.month===e.competenceDate.slice(0,7)&&ok(e)?{...e,recurrenceRuleId:link.ruleId,recurrenceMonth:link.month,fixedBill:true}:e;
  })};
}
