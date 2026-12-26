/* Início no celular (etapa 1 de docs/PLANO_CELULAR_E_GESTAO.md): responde primeiro "quanto posso
   gastar" e "onde estou gastando"; o restante do painel fica em "Relatório completo". */
import {useEffect,useState,type ReactNode} from 'react';
import {calculateBudgetUsage,calculateCashTotals,calculateSafeSpend,formatBRL,type LocalFinancialState} from '../domain';
import {load} from './MonthlyBudget';
import {Bell,Landmark,WalletCards} from 'lucide-react';
import type {BudgetSyncView} from './use-budget-sync';
import './mobile-home.css';
import {usePhone} from './use-phone';
import {CategoryRow,Donut,limitStatus} from './CommonPieces';
import {categoryStyle} from './category-style';

export function monthSpending(state:LocalFinancialState,today:string,history:{categoryId:string;month:string;limitCents:string|null;recordedAt:string}[]){
  const month=today.slice(0,7),limits=new Map<string,bigint>();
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
  onAccounts:()=>void;onBanks?:()=>void;onMovements:()=>void;onPlanning:()=>void;onFull:()=>void;onReport:()=>void;split:ReactNode;note?:ReactNode;subscriptions?:ReactNode};

export function MobileHome({state,today,ownerId,serverId,budgetSync,pending,onAccounts,onBanks,onMovements,onPlanning,onFull,onReport,split,note,subscriptions}:Props){
  const [local,setLocal]=useState<ReturnType<typeof load>>([]);
  useEffect(()=>{if(budgetSync)return;try{setLocal(load('atlas:budget-draft:v1:'+encodeURIComponent(serverId)+':'+ownerId));}catch{setLocal([]);}},[ownerId,serverId,budgetSync]);
  const history=budgetSync?budgetSync.snapshot?.confirmed??[]:local;
  const safe=calculateSafeSpend(state,today);
  const daysLeft=BigInt(Number(safe.through.slice(8))-Number(today.slice(8))+1);
  const cash=calculateCashTotals(state,{start:today.slice(0,7)+'-01',end:today});
  const rows=monthSpending(state,today,history),top=rows.slice(0,4);
  const styleOf=(id:string)=>categoryStyle(state.categories.find(c=>c.id===id)!,state.categories);
  /* só as categorias principais, para a subcategoria não contar duas vezes; o resto vira "Outros" */
  const roots=rows.filter(r=>!state.categories.find(c=>c.id===r.id)?.parentId&&r.spent>0n);
  const rest=cash.expenseCents-roots.reduce((sum,r)=>sum+r.spent,0n);
  const slices=[...roots.map(r=>({id:r.id,label:r.name,cents:r.spent,color:styleOf(r.id).color})),...(rest>0n?[{id:'other',label:'Outros',cents:rest,color:'var(--muted)'}]:[])];
  const over=rows.find(r=>limitStatus(r.spent,r.limit)==='over');
  const until=safe.through.slice(8)+'/'+safe.through.slice(5,7);
  const short=safe.shortfallCents!==undefined&&safe.shortfallCents>0n;
  return <div className="mobile-home">
    {note}
    <section className={'mobile-home-hero'+(short?' is-short':'')} aria-label="Quanto posso gastar no mês">
      {safe.complete&&safe.safeCents!==undefined?<>
        <span>{short?'Vai faltar até '+until:'Você ainda pode gastar até '+until}</span>
        <strong>{formatBRL(short?safe.shortfallCents!:safe.safeCents)}</strong>
        <p>{short?'As contas em aberto passam do dinheiro disponível.':'Cerca de '+formatBRL(safe.safeCents/daysLeft)+' por dia, já separando as contas que faltam pagar.'}</p>
      </>:<>
        <span>Quanto posso gastar</span>
        <strong className="is-pending">Falta conferir o saldo</strong>
        <p>Confirme o saldo atual das suas contas para o app calcular.</p>
        <button type="button" className="button button--primary" onClick={onAccounts}>Conferir contas</button>
      </>}
    </section>
    <div className="mobile-home-shortcuts">
      <button type="button" onClick={onAccounts}><WalletCards size={22} aria-hidden="true"/>Minhas contas</button>
      {onBanks?<button type="button" onClick={onBanks}><Landmark size={22} aria-hidden="true"/>Bancos</button>:null}
    </div>
    {over?<button type="button" className="mobile-home-alert" onClick={onPlanning}><Bell size={22} aria-hidden="true"/><span><b>{over.name} passou do limite</b> em {formatBRL(over.spent-over.limit!)}. Quer ajustar?</span></button>:null}
    <section className="mobile-home-card" aria-label="Seu mês até agora">
      <h2>Seu mês até agora</h2>
      <div className="mobile-home-pair"><div><span>Entrou</span><b>{formatBRL(cash.incomeCents)}</b></div><div><span>Saiu</span><b>{formatBRL(cash.expenseCents)}</b></div></div>
      {slices.length?<Donut caption="Gastos no mês" slices={slices}/>:null}
      {top.map(row=><CategoryRow key={row.id} name={row.name} style={styleOf(row.id)} spentCents={row.spent} limitCents={row.limit} onClick={onMovements}/>)}
      {!top.length?<p className="mobile-home-note">Nenhum gasto com categoria neste mês.</p>:null}
      <button type="button" className="button button--primary mobile-home-report" onClick={onReport}>Relatório do mês</button>
      <div className="mobile-home-links"><button type="button" className="text-button" onClick={onMovements}>Ver gastos</button><button type="button" className="text-button" onClick={onPlanning}>Definir limites</button></div>
    </section>
    {subscriptions}
    {split}
    <button type="button" className="mobile-home-full" onClick={onFull}>Ver relatório completo{pending?' · '+pending+' pendência(s)':''}</button>
  </div>;
}
