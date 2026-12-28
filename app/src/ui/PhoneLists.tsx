import {formatBRL} from './money';
/* Gastos e Contas no celular (etapa 5 de docs/PLANO_LAYOUT_CELULAR.md). As ações de cada
   item continuam as mesmas; aqui fica só a forma de mostrar e de abrir. */
import {useState,type CSSProperties,type ReactNode} from 'react';
import {ArrowDownLeft,ArrowLeftRight,Copy,CreditCard,History,Landmark,Link2,Pencil,PiggyBank,RotateCcw,Tag,Unlink2,Wallet,WalletCards,type LucideIcon} from 'lucide-react';
import {calculateCashTotals,type FinancialEvent,type LocalFinancialState} from '../domain';
import {categoryStyle} from './category-style';
import {canReclassify} from '../application/category-overrides';
import {looksLikeBankRefund} from '../domain/bank-refunds';
import {eventAmountSign,eventLabel,eventStatusLabel,formatFinancialDate} from './financial-view';
import {invoiceDescription} from '../application/keyword-rules';
import {DialogFrame} from './Forms';
import {AnimatedMetric} from './motion';
import './phone-lists.css';

export function PhoneRow({id,icon:Icon,color,title,subtitle,value,income=false,onClick}:{id:string;icon:LucideIcon;color:string;title:string;subtitle:string;value:string;income?:boolean;onClick:()=>void}){
  return <button type="button" className="nx-item" data-nexo-record={id} style={{'--cat':color} as CSSProperties} onClick={onClick}>
    <span className="nx-item-icon" aria-hidden="true"><Icon size={20}/></span>
    <span className="nx-item-main"><b>{title}</b><small>{subtitle}</small></span>
    <b className={'nx-item-value'+(income?' is-income':'')}>{value}</b>
  </button>;
}

export function Sheet({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
  return <DialogFrame title={title} onClose={onClose}><div className="nx-sheet">{children}</div></DialogFrame>;
}

export function movementLook(state:LocalFinancialState,event:FinancialEvent):{icon:LucideIcon;color:string;label:string}{
  if(event.kind==='income')return {icon:ArrowDownLeft,color:'var(--positive,var(--accent))',label:'Entrou'};
  if(event.kind==='transfer')return {icon:ArrowLeftRight,color:'var(--muted)',label:'Transferência'};
  if(event.kind!=='expense')return {icon:ArrowLeftRight,color:'var(--muted)',label:event.source==='opening_balance'?'Saldo inicial':'Ajuste'};
  const category=state.categories.find(c=>c.id===event.categoryId);
  if(!category&&invoiceDescription(event.description))return {icon:CreditCard,color:'var(--muted)',label:'Pagamento de fatura'};
  if(!category)return {icon:Tag,color:'var(--muted)',label:'Sem categoria'};
  const style=categoryStyle(category,state.categories);
  return {icon:style.Icon,color:style.color,label:category.name};
}

/* "Compra no débito|LOJA": o nome de quem recebeu vai no título e a forma de pagar, embaixo. */
export const merchantName=(description:string)=>description.split('|').pop()!.trim()||description;
export const paymentMethod=(description:string)=>description.includes('|')?description.split('|')[0]!.trim():'';

/* Janela de um lançamento. As condições de cada ação são as mesmas da lista do computador. */
export function MovementDetail({state,event,history,cancelled,editable,refundCredits,returnedCents,invoiceStatus,onSimilar,onEdit,onReverse,onReclassify,onBankRefund,onUnlinkRefund,onUndoTransfer,onUndoBill,onInvoice,onUnlinkInvoice}:{
  state:LocalFinancialState;event:FinancialEvent;history:FinancialEvent[];cancelled:boolean;editable:boolean;refundCredits:FinancialEvent[];returnedCents:bigint;invoiceStatus?:{paid:bigint;names:string[];connected?:boolean}|undefined;
  onSimilar:()=>void;onEdit:(event:FinancialEvent)=>void;onReverse:(event:FinancialEvent)=>void;onReclassify?:((ids:string[])=>void)|undefined;onBankRefund?:((id:string)=>void)|undefined;onUnlinkRefund?:((id:string)=>void)|undefined;onUndoTransfer?:((id:string)=>void)|undefined;onUndoBill?:((id:string)=>void)|undefined;onInvoice?:((id:string)=>void)|undefined;onUnlinkInvoice?:((id:string)=>void)|undefined;
}){
  const [historyOpen,setHistoryOpen]=useState(false);
  const look=movementLook(state,event),Icon=look.icon;
  const account=state.accounts.find(a=>a.id===event.accountId),category=state.categories.find(c=>c.id===event.categoryId);
  const status=returnedCents>0n?'':eventStatusLabel(event,category);
  const info=[formatFinancialDate(event.competenceDate),account?.name??'Conta',paymentMethod(event.description)||eventLabel(event),
    status==='Realizado'?'':status,event.dueDate&&event.certainty==='confirmed'?'Vence '+formatFinancialDate(event.dueDate):''].filter(Boolean).join(' · ');
  const special=event.ownTransfer||returnedCents>0n?false:editable&&looksLikeBankRefund(event)&&!!onBankRefund?'refund':editable&&!invoiceStatus?.connected&&event.kind==='expense'&&invoiceDescription(event.description)&&!!onInvoice?'invoice':false;
  const plain=!event.ownTransfer&&returnedCents===0n&&!special&&editable;
  const reclassify=plain&&onReclassify&&canReclassify(event)?onReclassify:undefined;
  const style={'--cat':look.color} as CSSProperties;
  return <article data-nexo-record={event.id} className="history-row nx-detail" style={style}>
    <div className="movement-main nx-detail-head">
      <span className="nx-detail-icon" aria-hidden="true"><Icon size={30}/></span>
      <span className="movement-name-line"><strong>{event.source==='opening_balance'?'Saldo inicial':merchantName(event.description)}</strong>
        {history.length>0?<button type="button" className="movement-history-toggle" data-tooltip={`Histórico de alterações (${history.length})`} aria-label={`Histórico de alterações de ${event.description} (${history.length})`} aria-expanded={historyOpen} aria-controls={'movement-history-'+event.id} onClick={()=>setHistoryOpen(v=>!v)}><History size={18} aria-hidden="true"/></button>:null}</span>
      <span className="movement-amount">{eventAmountSign(event)} {formatBRL(event.amountCents)}</span>
      <small>{info}</small>
    </div>
    {event.kind==='expense'||category?<div className="nx-detail-category"><Icon size={22} aria-hidden="true"/><span>{look.label}</span>{reclassify?<button type="button" aria-label="Alterar categoria" onClick={()=>reclassify([event.id])}>{category?'Trocar':'Escolher'}</button>:null}</div>:null}
    {invoiceStatus&&returnedCents===0n?<p className="nx-detail-note">{invoiceStatus.paid>=event.amountCents?'Pagamento de fatura vinculado':'Pagamento parcialmente vinculado'} · {formatBRL(invoiceStatus.paid)} · {invoiceStatus.names.join(', ')}</p>:null}
    {returnedCents>0n?<p className="nx-detail-note"><b>{returnedCents===event.amountCents?'Estornada integralmente':'Estornada parcialmente'}</b> · Impacto líquido da compra {formatBRL(event.amountCents-returnedCents)}</p>:editable&&looksLikeBankRefund(event)?<p className="nx-detail-note">Possível estorno · confirme a compra original</p>:null}
    <div className="history-actions">
      {event.fixedBill&&onUndoBill?<button type="button" className="nx-wide-action" onClick={()=>onUndoBill(event.id)}>Não é essa conta</button>:null}
      {event.ownTransfer&&onUndoTransfer?<button type="button" className="nx-wide-action" onClick={()=>onUndoTransfer(event.id)}>Não é transferência</button>:null}
      {invoiceStatus?.connected&&onUnlinkInvoice?<button type="button" className="nx-wide-action" onClick={()=>onUnlinkInvoice(event.id)}><Unlink2 size={18} aria-hidden="true"/>Desfazer vínculo da fatura</button>:null}
      {special==='refund'?<button type="button" className="nx-wide-action" onClick={()=>onBankRefund!(event.id)}><Link2 size={18} aria-hidden="true"/>Vincular estorno</button>:null}
      {special==='invoice'?<button type="button" className="nx-wide-action" onClick={()=>onInvoice!(event.id)}><CreditCard size={18} aria-hidden="true"/>{invoiceStatus?'Conferir fatura':'Vincular fatura'}</button>:null}
      <div className="nx-tiles">
        {plain?<button type="button" onClick={()=>onEdit(event)}><Pencil size={24} aria-hidden="true"/>Editar</button>:null}
        <button type="button" onClick={onSimilar}><Copy size={24} aria-hidden="true"/>Ver iguais</button>
        {plain?<button type="button" className="is-danger" onClick={()=>onReverse(event)}><RotateCcw size={24} aria-hidden="true"/>Estornar</button>:null}
      </div>
      {!editable&&!event.ownTransfer&&returnedCents===0n?<span className="nx-detail-note">{cancelled?'Estornado ou cancelado · histórico preservado':'Lançamento preservado'}</span>:null}
    </div>
    {refundCredits.length>0?<ul className="nexo-refund-credits" aria-label="Estornos bancários confirmados">{refundCredits.map(credit=><li key={credit.id}>
      <span><strong>{credit.description}</strong><small>{formatFinancialDate(credit.competenceDate)}</small></span><strong className="positive">+{formatBRL(credit.amountCents)}</strong>
      {onUnlinkRefund?<button type="button" className="text-button nexo-movement-action" aria-label={'Desvincular estorno: '+credit.description} onClick={()=>onUnlinkRefund(credit.id)}><Unlink2 size={16}/></button>:null}
    </li>)}</ul>:null}
    {history.length>0?<div id={'movement-history-'+event.id} className="movement-history" hidden={!historyOpen}><ol>{history.map(previous=><li key={previous.id}>
      <span><strong>{previous.reversesEventId!==undefined?'Estorno técnico':previous.status==='cancelled'?'Cancelamento':'Versão anterior'}</strong> · {previous.description}</span>
      <span>{eventAmountSign(previous)}{formatBRL(previous.amountCents)} · {formatFinancialDate(previous.competenceDate)}</span>
    </li>)}</ol></div>:null}
  </article>;
}

export const shortMethod=(description:string)=>{const method=paymentMethod(description);return /pix/i.test(method)?'Pix':/d[ée]bito/i.test(method)?'Débito':/cr[ée]dito/i.test(method)?'Crédito':method;};

export const accountIcon=(kind:string):LucideIcon=>kind==='checking'||kind==='digital'?Landmark:kind==='savings'?PiggyBank:kind==='cash'?Wallet:WalletCards;

/* Total do mês escolhido e um risco por dia; o último dia com dados fica em verde. */
export function MonthHero({state,month,today,picker,onPickDay}:{state:LocalFinancialState;month:string;today:string;picker:ReactNode;onPickDay:(date:string)=>void}){
  const [scrub,setScrub]=useState<number>();
  const current=month===today.slice(0,7);
  const last=current?Number(today.slice(8)):new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
  const day=(n:number)=>month+'-'+String(n).padStart(2,'0');
  const dayAt=(e:{clientX:number;currentTarget:HTMLElement})=>{const box=e.currentTarget.getBoundingClientRect();return Math.min(last-1,Math.max(0,Math.floor((e.clientX-box.left)/box.width*last)));};
  const totals=calculateCashTotals(state,{start:day(1),end:day(last)});
  const days=Array.from({length:last},(_,i)=>calculateCashTotals(state,{start:day(i+1),end:day(i+1)}).expenseCents);
  const top=days.reduce((max,c)=>c>max?c:max,0n);
  const name=new Intl.DateTimeFormat('pt-BR',{month:'long',timeZone:'UTC'}).format(new Date(day(1)+'T12:00:00Z'));
  return <section className="nx-hero" aria-label={'Resumo de '+name}>
    <div className="nx-hero-top"><span>Saiu em {name}</span>{picker}</div>
    <strong><AnimatedMetric value={totals.expenseCents}/></strong>
    <p>Entrou <b className="is-income">{formatBRL(totals.incomeCents)}</b></p>
    <div className="nx-days">
      {scrub!==undefined&&scrub<last?<output className="nx-day-tip" style={{left:((scrub+.5)/last*100)+'%',transform:'translateX(-'+((scrub+.5)/last*100)+'%)'}}>{formatFinancialDate(day(scrub+1)).slice(0,5)} · {formatBRL(days[scrub]!)}</output>:null}
      <div className="nx-bars" key={month} role="slider" tabIndex={0} aria-label="Gastos por dia" aria-valuemin={1} aria-valuemax={last} aria-valuenow={(scrub??last-1)+1} aria-valuetext={formatFinancialDate(day((scrub??last-1)+1))+', '+formatBRL(days[scrub??last-1]??0n)}
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);setScrub(dayAt(e));}}
        onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))setScrub(dayAt(e));}}
        onPointerUp={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId))return;const i=dayAt(e);setScrub(i);onPickDay(day(i+1));}}
        onPointerCancel={()=>setScrub(undefined)}
        onKeyDown={e=>{const from=scrub??last-1;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();setScrub(Math.min(last-1,Math.max(0,from+(e.key==='ArrowLeft'?-1:1))));}else if(e.key==='Enter'){e.preventDefault();onPickDay(day(from+1));}}}>
        {days.map((cents,i)=><span key={i} className={i===scrub?'is-picked':current&&i===last-1?'is-today':''} style={{height:Math.max(6,top>0n&&cents>0n?Number(cents*100n/top):0)+'%',animationDelay:i*12+'ms'}}/>)}
      </div>
    </div>
  </section>;
}
