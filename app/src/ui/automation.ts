/* Automações pedidas pelo proprietário: classificar gastos, vincular estorno e pagamento de dívida.
   Só agem quando a correspondência é única; nunca mudam valores, datas ou saldos. */
import {isEntitySelectable,type Category,type LocalFinancialState} from '../domain';
import {bankRefundCandidates,confirmedBankRefunds,looksLikeBankRefund,type BankRefundLink} from '../domain/bank-refunds';
import {appendAllocation,liabilityPosition,paymentCapacity,type LiabilityRecord} from '../domain/liabilities';
import {canReclassify,type CategoryOverride} from '../application/category-overrides';
import {findPattern,type CategoryPattern} from '../application/category-patterns';
import {containsPhrase,invoiceDescription,keywordCategoryIds,words,type KeywordRule} from '../application/keyword-rules';
import {normalizeCategoryName} from '../application/category-library';
import {suggestHistoricalExpenseCategory} from './category-suggestions';
import {activeEventIds} from './financial-view';

/* palavra na descrição -> [grupo, categoria] da biblioteca do app; a ordem importa */
const merchants:[RegExp,string,string][]=[
  [/\b(uber eats|ifood|rappi|delivery)\b/,'Alimentação','Delivery'],
  [/\b(restaurante|churrascaria|pizzaria|sushi|marmitaria)\b/,'Alimentação','Restaurantes'],
  [/\b(lanchonete|lanches|pastelaria|hamburgueria|burger king|mcdonalds|mc donalds)\b/,'Alimentação','Lanches'],
  [/\b(padaria|panificadora)\b/,'Alimentação','Padaria'],
  [/\b(sorveteria|acai)\b/,'Alimentação','Açaí e sobremesas'],
  [/\b(supermercado|hipermercado|mercadinho|atacadao|assai|hortifruti)\b|\bmercado\b(?! (pago|livre))/,'Alimentação','Mercado'],
  [/\b(uber|99app|99pop|99 pop)\b/,'Transporte','Aplicativos'],
  [/\b(combustivel|gasolina|ipiranga)\b|\bposto\b(?! de saude)/,'Transporte','Combustível'],
  [/\b(estacionamento)\b/,'Transporte','Estacionamento'],
  [/\b(pedagio)\b/,'Transporte','Pedágio'],
  [/\b(farmacia|drogaria|drogasil|droga raia|pague menos)\b/,'Saúde','Medicamentos'],
  [/\b(smart fit|smartfit|academia)\b/,'Saúde','Academia'],
  [/\bspotify\b/,'Comunicação e tecnologia','Spotify'],
  [/\b(netflix|disney|prime video|youtube premium|hbo)\b/,'Comunicação e tecnologia','Streaming'],
  [/\b(cinema|cinemark|cinepolis)\b/,'Lazer','Cinema'],
  [/\b(barbearia)\b/,'Cuidados pessoais','Barbearia'],
];
const notAPurchase=/\b(fatura|estorno|transferencia|aplicacao|resgate|reembolso)\b/;

export type AutoCategories={updates:CategoryOverride[];missing:string[]};
/** state já deve estar com as classificações locais aplicadas. */
export function planAutoCategories(state:LocalFinancialState,owner:string,overrides:readonly CategoryOverride[],patterns:readonly CategoryPattern[]=[],rules:readonly KeywordRule[]=[]):AutoCategories{
  const active=activeEventIds(state),decided=new Set(overrides.map(r=>r.eventId));
  const usable=state.categories.filter(c=>c.userId===owner&&c.kind!=='income'&&isEntitySelectable(state.entityLifecycles??[],owner,'category',c.id));
  const only=(name:string,parentId?:string)=>{const rows=usable.filter(c=>c.parentId===parentId&&normalizeCategoryName(c.name)===normalizeCategoryName(name));return rows.length===1?rows[0]:undefined;};
  const updates:CategoryOverride[]=[],missing=new Set<string>();
  for(const event of state.events){
    if(event.userId!==owner||event.kind!=='expense'||event.categoryId||event.status!=='confirmed'||!active.has(event.id)||decided.has(event.id)||!canReclassify(event)||invoiceDescription(event.description))continue;
    let category:Category|undefined=findPattern(patterns,event.description,usable,{kind:'expense',accountId:event.accountId});
    if(!category){
      const ids=keywordCategoryIds([...rules],event.description,'expense',event.accountId,usable);
      if(ids.length>1)continue;
      category=usable.find(c=>c.id===ids[0]);
    }
    if(!category){
      const learned=suggestHistoricalExpenseCategory(event.description,state.categories,state.events);
      if(learned.matched){category=usable.find(c=>c.id===learned.suggestion?.categoryId);if(!category)continue;}
    }
    if(!category){
      const text=words(event.description);if(notAPurchase.test(text))continue;
      const rule=merchants.find(([pattern])=>pattern.test(text));if(!rule)continue;
      const [,group,name]=rule,parent=only(group);
      category=(parent?only(name,parent.id)??parent:only(name));
      if(!category){missing.add(group);continue;}
    }
    updates.push({eventId:event.id,categoryId:category.id});
  }
  return {updates,missing:[...missing]};
}

/** Estorno do mesmo valor de uma única compra elegível. "dismissed": vínculos que a pessoa desfez. */
export function planAutoRefunds(state:LocalFinancialState,owner:string,links:readonly BankRefundLink[],dismissed:ReadonlySet<string>):BankRefundLink[]{
  const added:BankRefundLink[]=[];
  for(const refund of state.events){
    if(refund.userId!==owner||dismissed.has(refund.id)||!looksLikeBankRefund(refund))continue;
    const all=[...links,...added];
    const same=bankRefundCandidates(state,owner,refund.id,all).filter(e=>e.amountCents===refund.amountCents&&![...confirmedBankRefunds({...state,bankRefundLinks:all}).values()].some(x=>x.id===e.id));
    if(same.length===1)added.push({refundId:refund.id,expenseId:same[0]!.id});
  }
  return added;
}

export type AutoPayment={eventId:string;target:string;amountCents:bigint;name:string};
/** O vínculo de pagamento não pode ser desfeito, por isso exige valor exato, data próxima e nome. */
export function planAutoPayments(records:LiabilityRecord[],state:LocalFinancialState,owner:string,today:string):AutoPayment[]{
  if(!records.length)return [];
  const position=liabilityPosition(records,state,today);if(position.invalid.length)return [];
  const active=activeEventIds(state),refunded=new Set([...confirmedBankRefunds(state).values()].map(e=>e.id));
  const linked=new Set(records.flatMap(r=>r.kind==='allocation'?[r.eventId]:[]));
  const cards=records.filter(r=>r.kind==='card').length,taken=new Set<string>(),result:AutoPayment[]=[];
  for(const event of state.events){
    if(event.userId!==owner||event.kind!=='expense'||event.status!=='confirmed'||!active.has(event.id)||event.reversesEventId||event.recurrenceJson||refunded.has(event.id)||linked.has(event.id))continue;
    if(paymentCapacity(state,event.id,today)!==event.amountCents||event.amountCents<=0n)continue;
    const account=state.accounts.find(a=>a.id===event.accountId);
    const matches=position.dues.filter(due=>!due.superseded&&!taken.has(due.id)&&due.remainingCents===event.amountCents
      &&Math.abs(Date.parse(due.date)-Date.parse(event.competenceDate))<=10*86400000
      &&(due.kind==='card'
        ?invoiceDescription(event.description)&&(cards===1||containsPhrase(event.description,due.name)||(!!account&&words(account.name)===words(due.name)))
        :containsPhrase(event.description,due.name)));
    if(matches.length!==1)continue;
    taken.add(matches[0]!.id);result.push({eventId:event.id,target:matches[0]!.id,amountCents:event.amountCents,name:matches[0]!.name});
  }
  return result;
}
/* identificador derivado do par: dois aparelhos geram o mesmo registro */
export async function paymentLinkId(eventId:string,target:string){
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('nexo-auto-payment:'+eventId+':'+target))).slice(0,16);
  bytes[6]=(bytes[6]!&15)|64;bytes[8]=(bytes[8]!&63)|128;
  const hex=[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}
export async function applyAutoPayments(records:LiabilityRecord[],state:LocalFinancialState,owner:string,today:string){
  let next=records,count=0;
  for(const payment of planAutoPayments(records,state,owner,today)){
    next=appendAllocation(next,state,today,{id:await paymentLinkId(payment.eventId,payment.target),kind:'allocation',target:payment.target,eventId:payment.eventId,amountCents:payment.amountCents.toString()});
    count++;
  }
  return {records:next,count};
}
