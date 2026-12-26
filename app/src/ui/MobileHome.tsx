/* Início no celular (etapa 1 de docs/PLANO_CELULAR_E_GESTAO.md): responde primeiro "quanto posso
   gastar" e "onde estou gastando"; o restante do painel fica em "Relatório completo". */
import {useEffect,useState,type ReactNode} from 'react';
import {calculateAccountBalance,hasReconciledOpeningBalance,calculateBudgetUsage,calculateCashTotals,calculateSafeSpend,formatBRL,type LocalFinancialState} from '../domain';
import {load} from './MonthlyBudget';
import {Bell,Eye,EyeOff,Landmark,PiggyBank,WalletCards} from 'lucide-react';
import {NexoSelect} from './NexoSelect';
import {setDisplayPref,useDisplayPref} from './display-prefs';
import type {BudgetSyncView} from './use-budget-sync';
import './mobile-home.css';
import {usePhone} from './use-phone';
import {CategoryRow,Donut,limitStatus} from './CommonPieces';
import {categoryStyle} from './category-style';

export function monthSpending(state:LocalFinancialState,today:string,history:{categoryId:string;month:string;limitCents:string|null;recordedAt:string}[],month=today.slice(0,7)){
  const limits=new Map<string,bigint>();
  for(const row of [...history].filter(r=>r.month===month).sort((a,b)=>a.recordedAt.localeCompare(b.recordedAt)))
    if(row.limitCents===null)limits.delete(row.categoryId);else limits.set(row.categoryId,BigInt(row.limitCents));
  /* categorias principais, mais as subcategorias que têm limite próprio */
  return state.categories.filter(c=>c.kind!=='income'&&(!c.parentId||limits.has(c.id)))
    .map(c=>({id:c.id,name:c.name,spent:calculateBudgetUsage(state,month,c.id,today).spentCents,limit:limits.get(c.id)}))
    .filter(row=>row.spent>0n||row.limit!==undefined)
    .sort((a,b)=>{const over=(r:{spent:bigint;limit:bigint|undefined})=>r.limit!==undefined&&r.spent>r.limit?1:0;return over(b)-over(a)||(a.spent<b.spent?1:a.spent>b.spent?-1:0);});
}

export {usePhone};

type Props={state:LocalFinancialState;today:string;ownerId:string;serverId:string;budgetSync?:BudgetSyncView;pending:number;
  onAccounts:()=>void;onBanks?:()=>void;onSave?:()=>void;onMovements:()=>void;onPlanning:()=>void;onFull:()=>void;onReport:()=>void;split:ReactNode;note?:ReactNode;subscriptions?:ReactNode};

/* Regra aprovada em 26/12/2026: "Você tem hoje" soma as contas disponíveis; "Guardado", as reservadas;
   restritas ficam fora. Com alguma conta sem saldo conferido, não há número. */
export function homeBalances(state:LocalFinancialState,today:string){
  const sum=(availability:'free'|'reserved')=>{
    const accounts=state.accounts.filter(a=>a.availability===availability&&!(a.kind==='other'&&a.name.trim().toLocaleLowerCase('pt-BR')==='recebimentos a conciliar'));
    const complete=accounts.every(a=>hasReconciledOpeningBalance(state,a.id));
    return {count:accounts.length,cents:complete?accounts.reduce((total,a)=>total+calculateAccountBalance(state,a.id,today),0n):undefined};
  };
  return {free:sum('free'),reserved:sum('reserved')};
}

export function MobileHome({state,today,ownerId,serverId,budgetSync,pending,onAccounts,onBanks,onSave,onMovements,onPlanning,onFull,onReport,split,note,subscriptions}:Props){
  const [local,setLocal]=useState<ReturnType<typeof load>>([]);
  useEffect(()=>{if(budgetSync)return;try{setLocal(load('atlas:budget-draft:v1:'+encodeURIComponent(serverId)+':'+ownerId));}catch{setLocal([]);}},[ownerId,serverId,budgetSync]);
  const history=budgetSync?budgetSync.snapshot?.confirmed??[]:local;
  const safe=calculateSafeSpend(state,today);
  const daysLeft=BigInt(Number(safe.through.slice(8))-Number(today.slice(8))+1);
  const current=today.slice(0,7),[month,setMonth]=useState(current),past=month!==current;
  const [year,monthNumber]=[Number(today.slice(0,4)),Number(today.slice(5,7))];
  const months=Array.from({length:12},(_,i)=>new Date(Date.UTC(year,monthNumber-1-i,1)).toISOString().slice(0,7));
  const monthName=(value:string)=>{const name=new Intl.DateTimeFormat('pt-BR',{month:'long',timeZone:'UTC'}).format(new Date(value+'-01T12:00:00Z'));return name[0]!.toUpperCase()+name.slice(1)+(value.slice(0,4)===today.slice(0,4)?'':' '+value.slice(0,4));};
  const end=past?new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10):today;
  const cash=calculateCashTotals(state,{start:month+'-01',end});
  const rows=monthSpending(state,today,history,month),top=rows.slice(0,4);
  const hidden=useDisplayPref('hide-values');
  const styleOf=(id:string)=>categoryStyle(state.categories.find(c=>c.id===id)!,state.categories);
  /* só as categorias principais, para a subcategoria não contar duas vezes; o resto vira "Outros" */
  const roots=rows.filter(r=>!state.categories.find(c=>c.id===r.id)?.parentId&&r.spent>0n);
  const rest=cash.expenseCents-roots.reduce((sum,r)=>sum+r.spent,0n);
  const slices=[...roots.map(r=>({id:r.id,label:r.name,cents:r.spent,color:styleOf(r.id).color})),...(rest>0n?[{id:'other',label:'Outros',cents:rest,color:'var(--muted)'}]:[])];
  const over=monthSpending(state,today,history).find(r=>limitStatus(r.spent,r.limit)==='over');
  const {free,reserved}=homeBalances(state,today);
  const has=free.count>0&&free.cents!==undefined;
  const until=safe.through.slice(8)+'/'+safe.through.slice(5,7);
  const short=safe.shortfallCents!==undefined&&safe.shortfallCents>0n;
  return <div className="mobile-home">
    <div className="mobile-home-top">
      <NexoSelect aria-label="Mês do resumo" value={month} onChange={e=>setMonth(e.target.value)}>{months.map(value=><option key={value} value={value}>{monthName(value)}</option>)}</NexoSelect>
      <button type="button" className="icon-button" aria-pressed={hidden} aria-label={hidden?'Mostrar valores':'Esconder valores'} onClick={()=>setDisplayPref('hide-values',!hidden)}>{hidden?<EyeOff size={22}/>:<Eye size={22}/>}</button>
    </div>
    {note}
    <section className={'mobile-home-hero'+(short?' is-short':'')} aria-label="Quanto posso gastar no mês">
      <span>Você tem hoje</span>
      {has?<strong>{formatBRL(free.cents!)}</strong>:<strong className="is-pending">Falta conferir o saldo</strong>}
      {safe.complete&&safe.safeCents!==undefined?
        short?<p><b>Vai faltar {formatBRL(safe.shortfallCents!)}</b> até {until}: as contas em aberto passam do dinheiro disponível.</p>
        :<p>Pode gastar mais <b>{formatBRL(safe.safeCents)}</b> até {until}, cerca de {formatBRL(safe.safeCents/daysLeft)} por dia.</p>
        :<p>Confirme o saldo atual das suas contas para o app calcular quanto você pode gastar.</p>}
      {has&&safe.complete?null:<button type="button" className="button button--primary" onClick={onAccounts}>Conferir contas</button>}
    </section>
    <div className="mobile-home-pair mobile-home-totals">
      <div><span>Entrou {past?'em '+monthName(month):'no mês'}</span><b className="is-income">{formatBRL(cash.incomeCents)}</b></div>
      <div><span>Guardado</span><b>{reserved.cents===undefined?'Falta conferir':formatBRL(reserved.cents)}</b></div>
    </div>
    <div className="mobile-home-shortcuts">
      <button type="button" onClick={onAccounts}><WalletCards size={22} aria-hidden="true"/>Minhas contas</button>
      {onBanks?<button type="button" onClick={onBanks}><Landmark size={22} aria-hidden="true"/>Bancos</button>:null}
    </div>
    {over?<button type="button" className="mobile-home-alert" onClick={onPlanning}><Bell size={22} aria-hidden="true"/><span><b>{over.name} passou do limite</b> em {formatBRL(over.spent-over.limit!)}. Quer ajustar?</span></button>:null}
    <section className="mobile-home-card" aria-label={past?'Seu mês de '+monthName(month):'Seu mês até agora'}>
      <h2>{past?'Seu mês de '+monthName(month):'Seu mês até agora'}</h2>
      <Donut caption={past?'Saiu em '+monthName(month):'Saiu no mês'} valueCents={cash.expenseCents} slices={slices}/>
      {top.map(row=><CategoryRow key={row.id} name={row.name} style={styleOf(row.id)} spentCents={row.spent} limitCents={row.limit} onClick={onMovements}/>)}
      {!top.length?<p className="mobile-home-note">Nenhum gasto com categoria neste mês.</p>:null}
      <button type="button" className="button button--secondary mobile-home-report" onClick={onReport}>Relatório do mês</button>
      <div className="mobile-home-links"><button type="button" className="text-button" onClick={onMovements}>Ver gastos</button><button type="button" className="text-button" onClick={onPlanning}>Definir limites</button></div>
    </section>
    <button type="button" className="button button--primary mobile-home-save" onClick={reserved.count&&onSave?onSave:onAccounts}><PiggyBank size={22} aria-hidden="true"/>{reserved.count?'Guardar dinheiro':'Criar conta para guardar'}</button>
    {subscriptions}
    {split}
    <button type="button" className="mobile-home-full" onClick={onFull}>Ver relatório completo{pending?' · '+pending+' pendência(s)':''}</button>
  </div>;
}
