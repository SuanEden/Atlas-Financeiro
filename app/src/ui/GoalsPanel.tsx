import {formatBRL} from './money';
import {NexoDateField} from './NexoDateField';
import {useEffect,useMemo,useState} from 'react';
import {liveQuery} from 'dexie';
import {parseBRL} from '../domain';
import {goalProgress,type Goal,type GoalContribution,type LiabilityRecord} from '../domain/liabilities';
import {LiabilityStore} from '../application/liability-store';
import {DialogFrame} from './Forms';
import {formatFinancialDate} from './financial-view';
export function GoalsPanel({ownerId,serverId,today,syncAvailable=false}:{ownerId:string;serverId?:string;today:string;syncAvailable?:boolean}){
 const store=useMemo(()=>new LiabilityStore(ownerId,serverId??'local'),[ownerId,serverId]);
 const [records,setRecords]=useState<LiabilityRecord[]>([]),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [dialog,setDialog]=useState<'create'|'contribute'|null>(null),[name,setName]=useState(''),[amount,setAmount]=useState(''),[due,setDue]=useState(today),[goalId,setGoalId]=useState('');
 useEffect(()=>{setReady(false);const subscription=liveQuery(()=>store.read()).subscribe({next:value=>{setRecords(value);setReady(true);},error:()=>setError('Não foi possível ler as metas. Nenhum dado foi alterado.')});return()=>subscription.unsubscribe();},[store]);
 const goals=records.filter((r):r is Goal=>r.kind==='goal');
 const progress=goals.map(goal=>({goal,...goalProgress(records,goal,today)}));
 async function save(){if(busy||!ready||!dialog)return;setBusy(true);setError('');setNotice('');try{
  const row:LiabilityRecord=dialog==='create'?{id:crypto.randomUUID(),kind:'goal',name:name.trim(),targetCents:parseBRL(amount).toString(),due,date:today}:{id:crypto.randomUUID(),kind:'goal_contribution',goalId,amountCents:parseBRL(amount).toString(),date:today};
  await store.update(old=>[...old,row]);setDialog(null);setNotice('Meta atualizada neste dispositivo. Nenhum saldo bancário foi alterado.');
 }catch(e){setError(e instanceof Error?e.message:'Não foi possível salvar.');}finally{setBusy(false);}}
 const close=()=>{if(!busy){setDialog(null);setError('');}};
 return <section className="flow-section planning-goals" aria-labelledby="planning-goals-title">
 <div className="section-heading"><div><p className="section-kicker">Objetivos financeiros</p><h2 id="planning-goals-title">Histórico de metas e aportes declarados</h2></div><button type="button" className="button button--primary" disabled={!ready||busy} onClick={()=>{setName('');setAmount('');setDue(today);setError('');setDialog('create');}}>Nova meta</button></div>
 <p className="form-note">Acompanhe valores que você informa como reservados. Os aportes são registros de acompanhamento, não transferências, investimentos ou reservas bancárias. Não entram no saldo seguro. Backup na Central de dados. {syncAvailable?'Envio à nuvem conforme o estado da sincronização.':'Registros locais neste dispositivo.'}</p>
 <div className="forecast-grid"><div><span>Metas independentes</span><strong>{goals.length}</strong></div><div><span>Aportes declarados</span><strong>{formatBRL(progress.reduce((sum,g)=>sum+g.saved,0n))}</strong></div><div><span>Falta atingir</span><strong>{formatBRL(progress.reduce((sum,g)=>sum+g.remaining,0n))}</strong></div></div>
 {goals.length===0?<div className="compact-empty">Nenhum registro de meta independente.</div>:progress.map(g=><article className="budget-row goal-card" key={g.goal.id}><div className="liability-toolbar"><strong>{g.goal.name}</strong><span>{g.remaining===0n?'Concluída':g.overdue?'Prazo vencido':'Em andamento'}</span></div><p>Prazo: {formatFinancialDate(g.goal.due)} · {g.percent}%</p><progress aria-label={'Progresso '+g.goal.name} max={100} value={g.percent}/><div className="budget-values"><span>Objetivo <b>{formatBRL(BigInt(g.goal.targetCents))}</b></span><span>Reservado declarado <b>{formatBRL(g.saved)}</b></span><span>Falta <b>{formatBRL(g.remaining)}</b></span><span>Aporte mensal estimado <b>{g.monthly===null?'Prazo vencido':formatBRL(g.monthly)}</b></span></div><button type="button" className="button button--secondary" disabled={busy} onClick={()=>{setGoalId(g.goal.id);setAmount('');setError('');setDialog('contribute');}}>Registrar aporte</button><details><summary>Histórico de aportes</summary>{records.filter((r):r is GoalContribution=>r.kind==='goal_contribution'&&r.goalId===g.goal.id).map(r=><p key={r.id}>{formatFinancialDate(r.date)} · {formatBRL(BigInt(r.amountCents))}</p>)}</details></article>)}
 {dialog?<DialogFrame title={dialog==='create'?'Nova meta':'Registrar aporte'} onClose={close}><form className="liability-form" onSubmit={e=>{e.preventDefault();void save();}}>{dialog==='create'?<><label>Nome da meta<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label><NexoDateField label="Prazo" value={due} onChange={setDue} required min={today}/></>:<p className="form-note liability-full">Aporte declarado para {goals.find(g=>g.id===goalId)?.name}. Registre somente dinheiro efetivamente separado por você.</p>}<label>{dialog==='create'?'Valor objetivo (R$)':'Valor do aporte (R$)'}<input required inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label>{error?<p role="alert" className="form-error">{error}</p>:null}<footer className="dialog-actions"><button type="button" className="button button--ghost" disabled={busy} onClick={close}>Cancelar</button><button className="button button--primary" disabled={busy}>Salvar</button></footer></form></DialogFrame>:null}
 {!dialog&&error?<p role="alert" className="form-error">{error}</p>:null}{notice?<p role="status">{notice}</p>:null}
 </section>;
}
