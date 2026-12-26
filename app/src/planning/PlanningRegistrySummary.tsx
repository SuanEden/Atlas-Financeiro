import {useEffect,useState,type ReactNode} from 'react';
import {liveQuery} from 'dexie';
import {estimateMonthlyObligations} from './recurrence-estimate';
import {DialogFrame} from '../ui/Forms';
import {formatBRL} from '../domain';
import type {FinancialPlan} from './model';
import type {PlanningCloudPort} from './cloud-model';
import {planningScope,readPlanning,receiveInitialPlanning} from './store';
export function useRegistryPlan(ownerId:string,serverId:string|undefined,cloud:PlanningCloudPort|undefined){
 const [plan,setPlan]=useState<FinancialPlan|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const scope=planningScope(serverId);
 useEffect(()=>{
  let active=true;setError('');setPlan(null);
  const load=async()=>{
   const local=await readPlanning(ownerId,scope);
   if(active)setPlan(local);
   if(scope&&cloud&&navigator.onLine!==false){
    const result=await receiveInitialPlanning(ownerId,cloud,scope,()=>active);
    if(active)setPlan(result);
   }
  };
  const subscription=liveQuery(()=>readPlanning(ownerId,scope)).subscribe({next:value=>{if(active)setPlan(value);},error:()=>{if(active)setError('Não foi possível acompanhar o planejamento local.');}});
  void load().catch(e=>{if(active)setError(e instanceof Error?e.message:'Não foi possível receber o planejamento.');});
  return()=>{active=false;subscription.unsubscribe();};
 },[ownerId,scope,cloud,retry]);
 return {plan,error,refresh:()=>setRetry(n=>n+1)};
}
export function PlanningRegistrySummary({ownerId,serverId,cloud,onGoals,onRecurrences,month,months,inline=false}:{inline?:boolean;ownerId:string;serverId?:string;cloud?:PlanningCloudPort;onGoals:()=>void;onRecurrences:()=>void;month?:string;months:number}){
 const {plan,error,refresh}=useRegistryPlan(ownerId,serverId,cloud);
 const [detail,setDetail]=useState<'all'|'known'|'unknown'|null>(null);
 const active=plan?.recurrences.filter(r=>r.status==='active')??[];
 const estimate=plan?estimateMonthlyObligations(plan,months):null;
 const monthly=estimate?.monthlyCents??0n;
 const detailRows=estimate?.rows.filter(r=>detail==='all'||(detail==='known'?r.dueDay!==null:r.dueDay===null))??[];
 return <section className="flow-section nexo-planning-summary" aria-label="Cadastros do planejamento"><div className="section-heading"><div><p className="section-kicker">Planejamento pessoal</p><h2>Metas e recorrências cadastradas</h2></div><button className="button button--secondary" type="button" onClick={refresh}>Conferir planejamento</button></div>
 {error?<p role="alert" className="form-error">{error}</p>:null}
 {!plan?<p role="status">{error?"Planejamento indisponível.":"Conferindo planejamento…"}</p>:<><div className="forecast-grid"><div><span>Metas cadastradas</span><strong>{plan.goals.length}</strong></div><div><span>Recorrências ativas</span><strong>{active.length}</strong></div><div><span>Recorrências em rascunho</span><strong>{plan.recurrences.filter(r=>r.status==='draft').length}</strong></div><div><span>Despesas mensais planejadas</span><strong>{formatBRL(monthly)}</strong></div></div>{estimate?<><div className="nexo-analysis-hero"><span>Obrigações mensais estimadas · {months} meses {month?'a partir de '+month:''}</span><strong>{formatBRL(estimate.totalCents)}</strong><small>{estimate.rows.length} recorrências confirmadas · cenário de meses completos</small><button type="button" className="button button--secondary" onClick={()=>setDetail('all')}>Detalhar projeção</button></div><div className="nexo-analysis-grid"><button type="button" className="nexo-analysis-card" onClick={()=>setDetail('known')}><span>Com dia de vencimento</span><strong>{formatBRL(estimate.knownCents)}</strong><small>Ver compromissos</small></button><button type="button" className="nexo-analysis-card" onClick={()=>setDetail('unknown')}><span>Sem vencimento definido</span><strong>{formatBRL(estimate.unknownCents)}</strong><small>{estimate.unknownCount} recorrências · ver detalhes</small></button></div><p className="form-note">Cenário de {months} meses completos: {formatBRL(monthly)} por mês. Não desconta pagamentos realizados, não gera datas nem soma ao livro-caixa para evitar duplicidade. {estimate.excludedCount?'Outras frequências ou valores não definidos: '+estimate.excludedCount+' item(ns) fora desta estimativa mensal.':''}</p>{detail!==null?<DetailFrame inline={inline} title={detail==='known'?'Recorrências com vencimento':detail==='unknown'?'Recorrências sem vencimento':'Projeção de recorrências'} onClose={()=>setDetail(null)}><div className="chart-inspection"><div className="chart-inspection-total"><span>Total estimado em {months} meses</span><strong>{formatBRL(detailRows.reduce((n,r)=>n+r.projectedCents,0n))}</strong></div>{detailRows.length?detailRows.map(r=><div className="obligation-row" key={r.id}><span><strong>{r.name}</strong><small>{formatBRL(r.monthlyCents)} / mês · {r.dueDay===null?'Sem vencimento definido':'Dia '+r.dueDay}</small></span><b>{formatBRL(r.projectedCents)}</b></div>):<p>Nenhuma recorrência neste recorte.</p>}<p className="form-note">Previsão manual, não saldo realizado.</p></div></DetailFrame>:null}</>:null}<div className="planning-backup"><button type="button" className="button button--secondary" onClick={onGoals}>Ver metas e reservas</button><button type="button" className="button button--secondary" onClick={onRecurrences}>Ver recorrências</button></div></>}
 </section>;
}
/* Dentro de uma janela do celular o detalhe abre no próprio corpo, sem janela sobre janela. */
function DetailFrame({inline,title,onClose,children}:{inline:boolean;title:string;onClose:()=>void;children:ReactNode}){
 if(!inline)return <DialogFrame title={title} onClose={onClose}>{children}</DialogFrame>;
 return <section aria-label={title} ref={node=>node?.scrollIntoView({block:'start'})}><h3>{title}</h3>{children}<button type="button" className="button button--secondary" onClick={onClose}>Fechar detalhe</button></section>;
}
