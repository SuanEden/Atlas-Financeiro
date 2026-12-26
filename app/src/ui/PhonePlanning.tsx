/* Visão geral do Planejamento no celular (etapa 5, desenho aprovado em 26/12/2026).
   Cada linha abre numa janela o mesmo bloco que o computador mostra na página. */
import {useState,type ReactNode} from 'react';
import {AlertTriangle,Bell,CalendarDays,ChevronDown,FileText,Layers,LineChart,Repeat,Target} from 'lucide-react';
import {formatBRL,type LocalFinancialState} from '../domain';
import {calculateFinancialForecast} from '../domain';
import {monthlyFinancialReport} from '../domain/financial-insights';
import {estimateMonthlyObligations} from '../planning/recurrence-estimate';
import {PlanningRegistrySummary,useRegistryPlan} from '../planning/PlanningRegistrySummary';
import type {PlanningCloudPort} from '../planning/cloud-model';
import {PlanningInsights,usePlanningDigest} from './FinancialInsights';
import {Row,SheetHead} from './PhoneCategories';
import {Sheet} from './PhoneLists';
import {NexoMonthField} from './NexoMonthField';
import {NexoSelect} from './NexoSelect';
import {formatFinancialDate} from './financial-view';
import './phone-lists.css';
import './phone-planning.css';

type Panel='period'|'forecast'|'projection'|'goals'|'origin'|'alerts'|'report'|'registry';

export function PhonePlanningOverview({state,today,ownerId,serverId,cloud,month,months,onMonth,onMonths,onMovements,onGoals,onRecurrences,summary}:{
  state:LocalFinancialState;today:string;ownerId:string;serverId?:string|undefined;cloud?:PlanningCloudPort|undefined;month:string;months:number;
  onMonth:(month:string)=>void;onMonths:(months:number)=>void;onMovements:()=>void;onGoals:()=>void;onRecurrences:()=>void;summary:ReactNode;
}){
  const [panel,setPanel]=useState<Panel|null>(null);
  const {plan,error}=useRegistryPlan(ownerId,serverId,cloud);
  const estimate=plan?estimateMonthlyObligations(plan,months):null;
  const digest=usePlanningDigest(state,today,ownerId,serverId??'local');
  const forecast=calculateFinancialForecast(state,month,months);
  const report=monthlyFinancialReport(state,today.slice(0,7),today);
  const short=new Intl.DateTimeFormat('pt-BR',{month:'short',timeZone:'UTC'}).format(new Date(month+'-01T12:00:00Z')).replace('.','');
  const period=short.charAt(0).toUpperCase()+short.slice(1)+(month.slice(0,4)===today.slice(0,4)?'':' '+month.slice(0,4))+' · '+months+' meses';
  const active=estimate?.rows.length??0;
  const insights=(only:'projection'|'goals'|'origin'|'alerts'|'report')=><PlanningInsights only={only} months={months} month={month} state={state} today={today} ownerId={ownerId} serverId={serverId??'local'} onMovements={onMovements}/>;
  const sheet=(title:string,icon:typeof Bell,color:string,info:string,body:ReactNode)=><Sheet title={title} onClose={()=>setPanel(null)}><article className="history-row nx-detail">
    <SheetHead icon={icon} color={color} name={title} info={info}/>
    <div className="nx-plan-sheet">{body}</div>
  </article></Sheet>;
  return <div className="nx-phone nx-planning">
    <section className="nx-hero" aria-label="Resumo do planejamento">
      <div className="nx-hero-top"><span>A pagar por mês</span><button type="button" className="nx-pill" aria-label={'Período: '+period} onClick={()=>setPanel('period')}>{period}<ChevronDown size={16} aria-hidden="true"/></button></div>
      <strong className={estimate?'':'is-pending'}>{estimate?formatBRL(estimate.monthlyCents):error?'Indisponível':'Conferindo…'}</strong>
      <p>Estimativa · {active===1?'1 cobrança ativa':active+' cobranças ativas'}</p>
    </section>
    {error?<p role="alert">{error}</p>:null}
    <Row icon={CalendarDays} color="var(--accent)" title="Previsões e compromissos" subtitle={'Entra '+formatBRL(forecast.plannedIncomeCents)+' · sai '+formatBRL(forecast.plannedExpenseCents)} onClick={()=>setPanel('forecast')}/>
    <Row icon={Repeat} color="var(--nexo-cat-mercado)" title="Cobranças e recorrências" subtitle={plan?plan.recurrences.length+' cadastrada(s) · '+plan.goals.length+' meta(s)':'Planejamento pessoal'} onClick={()=>setPanel('registry')}/>
    <Row icon={LineChart} color="var(--nexo-cat-transporte)" title="Saldo futuro" subtitle="Simular cenários" onClick={()=>setPanel('projection')}/>
    <Row icon={Target} color="var(--nexo-cat-lazer)" title="Metas e aportes" subtitle={digest.goalCount===undefined?'Conferindo…':digest.goalCount+' meta(s) · '+formatBRL(digest.goalMonthlyCents??0n)+' por mês'} onClick={()=>setPanel('goals')}/>
    <Row icon={Layers} color="var(--nexo-cat-comida)" title="Compromissos por origem" subtitle="Cartões, dívidas e extrato" onClick={()=>setPanel('origin')}/>
    <Row icon={digest.alertCount?AlertTriangle:Bell} color="var(--nexo-warning)" title="Vencimentos" subtitle={digest.alertCount===undefined?'Conferindo…':digest.alertCount+' até '+formatFinancialDate(digest.through)} onClick={()=>setPanel('alerts')}/>
    <Row icon={FileText} color="var(--muted)" title="Relatório do mês" subtitle={'Resultado '+formatBRL(report.cash.resultCents)+' · exportar'} onClick={()=>setPanel('report')}/>

    {panel==='period'?sheet('Período',CalendarDays,'var(--accent)','Vale para todo o planejamento',<>
      <NexoMonthField label="Mês inicial do planejamento" value={month} onChange={onMonth}/>
      <label>Horizonte<NexoSelect aria-label="Horizonte" value={months} onChange={e=>onMonths(Number(e.target.value))}><option value={3}>3 meses</option><option value={6}>6 meses</option><option value={12}>12 meses</option></NexoSelect></label>
      <button type="button" className="button button--primary nx-wide" onClick={()=>setPanel(null)}>Pronto</button>
    </>):null}
    {panel==='forecast'?sheet('Previsões',CalendarDays,'var(--accent)',period,summary):null}
    {panel==='registry'?sheet('Cobranças e metas',Repeat,'var(--nexo-cat-mercado)',period,<PlanningRegistrySummary inline month={month} months={months} ownerId={ownerId} {...(serverId?{serverId}:{})} {...(cloud?{cloud}:{})} onGoals={onGoals} onRecurrences={onRecurrences}/>):null}
    {panel==='projection'?sheet('Saldo futuro',LineChart,'var(--nexo-cat-transporte)',months+' meses, a partir de hoje',insights('projection')):null}
    {panel==='goals'?sheet('Metas e aportes',Target,'var(--nexo-cat-lazer)','Comparação, sem criar transferências',<>{insights('goals')}<button type="button" className="button button--secondary nx-wide" onClick={onGoals}>Ver metas e reservas</button></>):null}
    {panel==='origin'?sheet('Por origem',Layers,'var(--nexo-cat-comida)',period,insights('origin')):null}
    {panel==='alerts'?sheet('Vencimentos',Bell,'var(--nexo-warning)','Até '+formatFinancialDate(digest.through),insights('alerts')):null}
    {panel==='report'?sheet('Relatório do mês',FileText,'var(--muted)','Realizado, regime de caixa',insights('report')):null}
  </div>;
}
