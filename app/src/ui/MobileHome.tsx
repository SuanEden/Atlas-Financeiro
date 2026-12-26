/* Início no celular (etapa 1 de docs/PLANO_CELULAR_E_GESTAO.md): responde primeiro "quanto posso
   gastar" e "onde estou gastando"; o restante do painel fica em "Relatório completo". */
import {useEffect,useState,type ReactNode} from 'react';
import {calculateBudgetUsage,calculateCashTotals,calculateSafeSpend,formatBRL,type LocalFinancialState} from '../domain';
import {load} from './MonthlyBudget';
import {Landmark,WalletCards} from 'lucide-react';
import type {BudgetSyncView} from './use-budget-sync';
import './mobile-home.css';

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

/* A tela resumida só existe no celular; no computador o painel continua idêntico. */
export function usePhone(){
  const read=()=>typeof matchMedia==='function'&&matchMedia('(max-width:760px)').matches;
  const [phone,setPhone]=useState(read);
  useEffect(()=>{if(typeof matchMedia!=='function')return;const media=matchMedia('(max-width:760px)'),change=()=>setPhone(media.matches);change();media.addEventListener('change',change);return()=>media.removeEventListener('change',change);},[]);
  return phone;
}

type Props={state:LocalFinancialState;today:string;ownerId:string;serverId:string;budgetSync?:BudgetSyncView;pending:number;
  onAccounts:()=>void;onBanks?:()=>void;onMovements:()=>void;onPlanning:()=>void;onFull:()=>void;onReport:()=>void;split:ReactNode;note?:ReactNode;subscriptions?:ReactNode};

export function MobileHome({state,today,ownerId,serverId,budgetSync,pending,onAccounts,onBanks,onMovements,onPlanning,onFull,onReport,split,note,subscriptions}:Props){
  const [local,setLocal]=useState<ReturnType<typeof load>>([]);
  useEffect(()=>{if(budgetSync)return;try{setLocal(load('atlas:budget-draft:v1:'+encodeURIComponent(serverId)+':'+ownerId));}catch{setLocal([]);}},[ownerId,serverId,budgetSync]);
  const history=budgetSync?budgetSync.snapshot?.confirmed??[]:local;
  const safe=calculateSafeSpend(state,today);
  const daysLeft=BigInt(Number(safe.through.slice(8))-Number(today.slice(8))+1);
  const cash=calculateCashTotals(state,{start:today.slice(0,7)+'-01',end:today});
  const rows=monthSpending(state,today,history),top=rows.slice(0,4),biggest=top.reduce((max,r)=>r.spent>max?r.spent:max,1n);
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
    <section className="mobile-home-card" aria-label="Seu mês até agora">
      <h2>Seu mês até agora</h2>
      <div className="mobile-home-pair"><div><span>Entrou</span><b>{formatBRL(cash.incomeCents)}</b></div><div><span>Saiu</span><b>{formatBRL(cash.expenseCents)}</b></div></div>
      {top.map(row=>{const over=row.limit!==undefined&&row.spent>row.limit,near=!over&&row.limit!==undefined&&row.spent*10n>=row.limit*8n;
        const width=Number((row.spent<0n?0n:row.spent)*100n/(row.limit??biggest));
        return <div className={'mobile-home-row'+(over?' is-over':near?' is-near':row.limit===undefined?' is-free':'')} key={row.id}>
          <div><span>{row.name}{over?<em> passou do limite</em>:near?<em> perto do limite</em>:null}</span><span>{formatBRL(row.spent)}{row.limit!==undefined?' de '+formatBRL(row.limit):''}</span></div>
          <i><i style={{width:Math.min(100,width)+'%'}}/></i>
        </div>;})}
      {!top.length?<p className="mobile-home-note">Nenhum gasto com categoria neste mês.</p>:null}
      <button type="button" className="button button--primary mobile-home-report" onClick={onReport}>Relatório do mês</button>
      <div className="mobile-home-links"><button type="button" className="text-button" onClick={onMovements}>Ver gastos</button><button type="button" className="text-button" onClick={onPlanning}>Definir limites</button></div>
    </section>
    {subscriptions}
    {split}
    <button type="button" className="mobile-home-full" onClick={onFull}>Ver relatório completo{pending?' · '+pending+' pendência(s)':''}</button>
  </div>;
}
