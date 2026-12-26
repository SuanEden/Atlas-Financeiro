/* Gastos e Contas no celular (etapa 5 de docs/PLANO_LAYOUT_CELULAR.md). As ações de cada
   item continuam as mesmas; aqui fica só a forma de mostrar e de abrir. */
import type {CSSProperties,ReactNode} from 'react';
import {ArrowDownLeft,ArrowLeftRight,CreditCard,Landmark,PiggyBank,Tag,Wallet,WalletCards,type LucideIcon} from 'lucide-react';
import {calculateCashTotals,formatBRL,type FinancialEvent,type LocalFinancialState} from '../domain';
import {categoryStyle} from './category-style';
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

export const accountIcon=(kind:string):LucideIcon=>kind==='checking'||kind==='digital'?Landmark:kind==='savings'?PiggyBank:kind==='cash'?Wallet:WalletCards;

/* Total do mês escolhido e um risco por dia; o último dia com dados fica em verde. */
export function MonthHero({state,month,today,picker}:{state:LocalFinancialState;month:string;today:string;picker:ReactNode}){
  const current=month===today.slice(0,7);
  const last=current?Number(today.slice(8)):new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
  const day=(n:number)=>month+'-'+String(n).padStart(2,'0');
  const totals=calculateCashTotals(state,{start:day(1),end:day(last)});
  const days=Array.from({length:last},(_,i)=>calculateCashTotals(state,{start:day(i+1),end:day(i+1)}).expenseCents);
  const top=days.reduce((max,c)=>c>max?c:max,0n);
  const name=new Intl.DateTimeFormat('pt-BR',{month:'long',timeZone:'UTC'}).format(new Date(day(1)+'T12:00:00Z'));
  return <section className="nx-hero" aria-label={'Resumo de '+name}>
    <div className="nx-hero-top"><span>Saiu em {name}</span>{picker}</div>
    <strong><AnimatedMetric value={totals.expenseCents}/></strong>
    <p>Entrou <b className="is-income">{formatBRL(totals.incomeCents)}</b></p>
    <div className="nx-bars" key={month} aria-hidden="true">{days.map((cents,i)=><span key={i} className={current&&i===last-1?'is-today':''} style={{height:Math.max(6,top>0n&&cents>0n?Number(cents*100n/top):0)+'%',animationDelay:i*12+'ms'}}/>)}</div>
  </section>;
}
