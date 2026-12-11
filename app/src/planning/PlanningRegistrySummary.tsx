import {useEffect,useState} from 'react';
import {formatBRL} from '../domain';
import type {FinancialPlan} from './model';
import type {PlanningCloudPort} from './cloud-model';
import {planningScope,readPlanning,receiveInitialPlanning} from './store';
export function PlanningRegistrySummary({ownerId,serverId,cloud,onGoals,onRecurrences}:{ownerId:string;serverId?:string;cloud?:PlanningCloudPort;onGoals:()=>void;onRecurrences:()=>void}){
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
  void load().catch(e=>{if(active)setError(e instanceof Error?e.message:'Não foi possível receber o planejamento.');});
  return()=>{active=false;};
 },[ownerId,scope,cloud,retry]);
 const active=plan?.recurrences.filter(r=>r.status==='active')??[];
 const monthly=active.filter(r=>r.direction==='expense'&&r.frequency==='monthly'&&r.cents!==null).reduce((sum,r)=>sum+BigInt(r.cents!),0n);
 return <section className="flow-section" aria-label="Cadastros do planejamento"><div className="section-heading"><div><p className="section-kicker">Planejamento pessoal</p><h2>Metas e recorrências cadastradas</h2></div><button className="button button--secondary" type="button" onClick={()=>setRetry(n=>n+1)}>Conferir planejamento</button></div>
 {error?<p role="alert" className="form-error">{error}</p>:null}
 {!plan?<p role="status">Conferindo planejamento…</p>:<><div className="forecast-grid"><div><span>Metas cadastradas</span><strong>{plan.goals.length}</strong></div><div><span>Recorrências ativas</span><strong>{active.length}</strong></div><div><span>Recorrências em rascunho</span><strong>{plan.recurrences.filter(r=>r.status==='draft').length}</strong></div><div><span>Despesas mensais planejadas</span><strong>{formatBRL(monthly)}</strong></div></div><p className="form-note">Cadastros do planejamento, separados de movimentações, saldos e projeções do caixa. Não geram pagamentos nem aportes automaticamente.</p><div className="planning-backup"><button type="button" className="button button--secondary" onClick={onGoals}>Ver metas e reservas</button><button type="button" className="button button--secondary" onClick={onRecurrences}>Ver recorrências</button></div></>}
 </section>;
}
