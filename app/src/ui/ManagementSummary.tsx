import {useEffect,useState} from 'react';
import {liveQuery} from 'dexie';
import {formatBRL,type LocalFinancialState} from '../domain';
import {managementKpis,budgetRemaining,percentLabel} from '../domain/management-kpis';
import {readPlanning} from '../planning/store';
import {netWorthValue} from '../planning/net-worth';
import type {FinancialPlan} from '../planning/model';
import {load} from './MonthlyBudget';
import type {BudgetSyncView} from './use-budget-sync';
export function ManagementSummary({state,today,ownerId,serverId,budgetSync,onPlanning}:{state:LocalFinancialState;today:string;ownerId:string;serverId:string;budgetSync?:BudgetSyncView;onPlanning:()=>void}){
 const [plan,setPlan]=useState<FinancialPlan|null>(null);
 const [local,setLocal]=useState<ReturnType<typeof load>|null>(null);
 useEffect(()=>{const sub=liveQuery(()=>readPlanning(ownerId)).subscribe({next:setPlan,error:()=>setPlan(null)});return()=>sub.unsubscribe();},[ownerId]);
 useEffect(()=>{if(budgetSync)return;const read=()=>{try{setLocal(load('atlas:budget-draft:v1:'+encodeURIComponent(serverId)+':'+ownerId));}catch{setLocal(null);}};read();window.addEventListener('storage',read);window.addEventListener('focus',read);return()=>{window.removeEventListener('storage',read);window.removeEventListener('focus',read);};},[ownerId,serverId,budgetSync]);
 const k=managementKpis(state,today),history=budgetSync?budgetSync.snapshot?.confirmed:local,b=history?budgetRemaining(state,today.slice(0,7),today,history):null;
 const emergency=plan?.goals.filter(g=>g.status==='active'&&g.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('pt-BR')==='reserva de emergencia')??[];
 const goal=emergency.length===1?emergency[0]:undefined,allocated=goal?.allocations.filter(a=>!a.canceledAt).reduce((n,a)=>n+BigInt(a.cents),0n);
 const latest=plan?.netWorthSnapshots?.slice().sort((a,b)=>b.date.localeCompare(a.date))[0];
 const stat=(label:string,value:string,description:string)=><div><span>{label}</span><strong>{value}</strong><small>{description}</small></div>;
 return <section className="flow-section management-summary" aria-label="Indicadores de gestão financeira"><div className="section-heading"><div><p className="section-kicker">Mês atual · caixa até hoje</p><h2>Indicadores de gestão financeira</h2></div><button className="text-button" type="button" onClick={onPlanning}>Abrir planejamento</button></div><div className="forecast-grid">{stat('Resultado mensal',formatBRL(k.report.cash.resultCents),'Realizado')}{stat('Vencimentos registrados',formatBRL(k.dueCents),k.dueCount+' compromissos, incluindo atrasos e próximos 7 dias')}{stat('Orçamento restante',b?formatBRL(b.remaining):'A configurar',b?b.excluded+' limite(s) subordinado(s) não somado(s)':'Limites confirmados por categoria')}{stat('Reserva de emergência planejada',allocated===undefined?'A configurar':formatBRL(allocated),goal?.targetCents!=null?'Meta '+formatBRL(BigInt(goal.targetCents)):'Aportes anotados, não saldo bancário verificado')}{stat('Taxa de economia de caixa',percentLabel(k.savingsBasisPoints),'Resultado ÷ receitas sem reembolsos')}{stat('Patrimônio líquido declarado',latest?formatBRL(netWorthValue(latest)):'A conferir',latest?'Posição de '+latest.date:'Registre em Preferências de conta')}</div><p className="form-note">Indicadores não alteram lançamentos. Vencimentos abrangem compromissos do livro-caixa, não somam automaticamente cartões manuais; a reserva é anotada no planejamento. Patrimônio é uma posição declarada, não cotação em tempo real.</p></section>;
}
