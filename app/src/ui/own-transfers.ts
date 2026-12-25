/* Pix/TED entre contas do próprio usuário chega do banco como despesa numa conta e receita na outra.
   O par é apenas marcado neste aparelho: nenhum lançamento, saldo ou liquidação é alterado. */
import type {FinancialEvent,LocalFinancialState} from '../domain';
import {confirmedBankRefunds,looksLikeBankRefund} from '../domain/bank-refunds';
import {canReclassify} from '../application/category-overrides';
import {words} from '../application/keyword-rules';
import {activeEventIds} from './financial-view';

export type OwnTransfer={outId:string;inId:string};
export type OwnTransferData={links:OwnTransfer[];dismissed:string[]};
export const ownTransfersChanged='nexo:own-transfers-changed';
const key=(scope:string)=>'nexo:own-transfers:v1:'+scope;
export function readOwnTransfers(storage:Pick<Storage,'getItem'>,scope:string):OwnTransferData{
  const value=JSON.parse(storage.getItem(key(scope))??'{"links":[],"dismissed":[]}') as Partial<OwnTransferData>|null;
  if(!value||!Array.isArray(value.links)||!Array.isArray(value.dismissed)||value.links.some(l=>!l||typeof l.outId!=='string'||typeof l.inId!=='string')||value.dismissed.some(id=>typeof id!=='string'))throw new Error('Marcações de transferência inválidas.');
  return {links:value.links,dismissed:value.dismissed};
}
export function writeOwnTransfers(storage:Pick<Storage,'setItem'>,scope:string,data:OwnTransferData){storage.setItem(key(scope),JSON.stringify(data));}
/** Desfaz a marcação e não deixa os dois lançamentos serem marcados de novo. */
export function dismissOwnTransfer(data:OwnTransferData,eventId:string):OwnTransferData{
  const pair=data.links.find(l=>l.outId===eventId||l.inId===eventId);if(!pair)return data;
  return {links:data.links.filter(l=>l!==pair),dismissed:[...new Set([...data.dismissed,pair.outId,pair.inId])]};
}

const bankTransfer=/\b(pix|ted|doc|transferencia|transf)\b/;
const purchase=/\b(restaurante|mercado|supermercado|padaria|farmacia|drogaria|lanchonete|posto|uber|ifood|loja|fatura)\b/;
function eligible(state:LocalFinancialState,owner:string){
  const active=activeEventIds(state),refunds=confirmedBankRefunds(state);
  const used=new Set<string>([...refunds.keys(),...[...refunds.values()].map(e=>e.id)]);
  const paid=new Map<string,bigint>();
  for(const s of state.settlements)if(s.userId===owner)paid.set(s.eventId,(paid.get(s.eventId)??0n)+s.amountCents);
  return (e:FinancialEvent)=>e.userId===owner&&active.has(e.id)&&canReclassify(e)&&e.status==='confirmed'&&!used.has(e.id)&&!looksLikeBankRefund(e)
    &&e.amountCents>0n&&paid.get(e.id)===e.amountCents&&bankTransfer.test(words(e.description))&&!purchase.test(words(e.description));
}
const day=(e:FinancialEvent)=>Date.parse(e.competenceDate)/86400000;
const pairs=(out:FinancialEvent,into:FinancialEvent)=>out.accountId!==into.accountId&&out.amountCents===into.amountCents&&Math.abs(day(out)-day(into))<=1;
/** Só marca quando cada lado tem um único par possível. Gasto já classificado não é considerado. */
export function planOwnTransfers(state:LocalFinancialState,owner:string,data:OwnTransferData,classified:ReadonlySet<string>=new Set()):OwnTransfer[]{
  const ok=eligible(state,owner),taken=new Set([...data.dismissed,...data.links.flatMap(l=>[l.outId,l.inId])]);
  const free=state.events.filter(e=>!taken.has(e.id)&&ok(e));
  const outs=free.filter(e=>e.kind==='expense'&&!e.categoryId&&!classified.has(e.id)),ins=free.filter(e=>e.kind==='income');
  return outs.flatMap(out=>{
    const matches=ins.filter(into=>pairs(out,into));
    return matches.length===1&&outs.filter(other=>pairs(other,matches[0]!)).length===1?[{outId:out.id,inId:matches[0]!.id}]:[];
  });
}
/** Projeção para telas e relatórios, nunca para gravação: o par deixa de somar como gasto e receita. */
export function projectOwnTransfers(state:LocalFinancialState,owner:string,links:readonly OwnTransfer[]):LocalFinancialState{
  if(!links.length)return state;
  const ok=eligible(state,owner),events=new Map(state.events.map(e=>[e.id,e])),marked=new Set<string>();
  for(const link of links){
    const out=events.get(link.outId),into=events.get(link.inId);
    if(out&&into&&out.kind==='expense'&&into.kind==='income'&&ok(out)&&ok(into)&&pairs(out,into)){marked.add(out.id);marked.add(into.id);}
  }
  return {...state,events:state.events.map(e=>{
    if(!marked.has(e.id))return e;
    const next:FinancialEvent={...e,kind:'adjustment',adjustmentDirection:e.kind==='income'?'increase':'decrease',ownTransfer:true};
    delete next.categoryId;return next;
  })};
}
