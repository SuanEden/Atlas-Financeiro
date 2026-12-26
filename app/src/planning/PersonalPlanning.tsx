import {TabMark} from '../ui/tab-motion';
import {Fold,FoldFeedback,Hero} from '../ui/PhoneFold';
import {usePhone} from '../ui/use-phone';
import {Sheet} from '../ui/PhoneLists';
import {BookOpen,Calculator,Cloud,History,PiggyBank,Wallet} from 'lucide-react';
import {estimateMonthlyObligations} from './recurrence-estimate';
import {useRecordHighlights} from '../ui/motion';
import {InvestmentPlanSimulator} from './InvestmentPlanSimulator';
import { NexoSelect } from '../ui/NexoSelect';
import {NexoDateField} from '../ui/NexoDateField';
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import type { Account, Category, LocalFinancialState } from '../domain';
import { calculateAccountBalance, hasReconciledOpeningBalance, formatBRL, parseBRL } from '../domain';
import {
  emptyPlan, proposedGoals, proposedRecurringNames, positiveCents, reservedForAccount, canReserve, sumGoalAllocations,
  sharedSummary, type FinancialPlan, type Goal, type PlannedRecurrence, type PlannedObligation,
  type SharedExpense, type ApprovedRule, type AccountPreference, type PlanFrequency, type Importance,
} from './model';
import { readPlanning, mutatePlanning, exportPlanning, importPlanning, readPlanningCloudEnabled, setPlanningCloudEnabled, syncPlanningCloud, planningScope, receiveInitialPlanning } from './store';
import type { PlanningCloudPort } from './cloud-model';
import { encryptPlanningBackup, decryptPlanningBackup, isEncryptedPlanningBackup } from './encrypted-backup';
import {sharedLedgerEvents,sharedLedgerCheck,equalParticipantShares} from './shared-ledger';
import {NetWorthPanel} from './NetWorthPanel';
import { searchExpenseEvents, NECESSITY_PAGE_SIZE } from './event-needs';

export type PersonalPlanningTab='investments'|'goals'|'recurrences'|'shared'|'obligations'|'rules'|'accounts'|'necessities';
type Editor=(change:(plan:FinancialPlan)=>FinancialPlan)=>Promise<void>;
const money=(cents:number|null|undefined)=>cents==null?'Não informado':formatBRL(BigInt(cents));
const cents=(value:string,optional=false):number|null=>{
  if(optional&&!value.trim())return null;
  return positiveCents(parseBRL(value));
};
const same=(a:string,b:string)=>a.trim().toLocaleLowerCase('pt-BR')===b.trim().toLocaleLowerCase('pt-BR');
const updateItem=<T extends {id:string}>(items:T[],id:string,fn:(item:T)=>T):T[]=>items.map(item=>item.id===id?fn(item):item);
const frequencyLabel:Record<PlanFrequency,string>={
  once:'Única',weekly:'Semanal',biweekly:'Quinzenal',monthly:'Mensal',
  quarterly:'Trimestral',semiannual:'Semestral',annual:'Anual',custom:'Personalizada'
};
const priorityLabel:Record<Goal['priority'],string>={high:'Alta',medium:'Média',low:'Baixa',unset:'A definir'};
const goalEditVersion=(goal:Goal)=>JSON.stringify([goal.id,goal.targetCents,goal.deadline,goal.priority]);
const necessityLabel:Record<Importance,string>={essential:'Essencial',important:'Importante',optional:'Opcional'};

export function PersonalPlanning({ownerId,accounts,categories,ledger,cloud,section,openBackup=false,serverId,projectionMonths=6}:{ownerId:string;serverId?:string;accounts:Account[];categories:Category[];ledger:LocalFinancialState;cloud?:PlanningCloudPort;section?:PersonalPlanningTab;openBackup?:boolean;projectionMonths?:number}) {
  const scope=planningScope(serverId);
  const [plan,setPlan]=useState<FinancialPlan>(()=>emptyPlan(ownerId));
  const [localTab,setTab]=useState<PersonalPlanningTab>('goals');
  const tab=section??localTab;
  const [loading,setLoading]=useState(true);
  useRecordHighlights('planning:'+ownerId+':'+(serverId??'local'),loading,[...plan.goals,...plan.recurrences,...plan.obligations]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [backupPassword,setBackupPassword]=useState('');
  const [cloudEnabled,setCloudEnabled]=useState(false);
  const [cloudBusy,setCloudBusy]=useState(false);
  const [cloudNotice,setCloudNotice]=useState('');
  const [cloudError,setCloudError]=useState('');
  const syncPromise=useRef<Promise<void>|null>(null);
  const currentOwner=useRef(ownerId);
  currentOwner.current=ownerId;
  useEffect(()=>{
    let active=true;
    setLoading(true);setPlan(emptyPlan(ownerId));setError('');
    setCloudEnabled(false);setCloudNotice('');setCloudError('');
    const initial=async()=>{
      if(scope&&cloud&&navigator.onLine!==false){
        try{return await receiveInitialPlanning(ownerId,cloud,scope,()=>active);}
        catch(reason){if(active)setCloudError(reason instanceof Error?reason.message:'Não foi possível receber o planejamento da nuvem.');}
      }
      return readPlanning(ownerId,scope);
    };
    void Promise.all([initial(),readPlanningCloudEnabled(ownerId,scope)])
      .then(([next,enabled])=>{if(active){setPlan(next);setCloudEnabled(enabled);}})
      .catch(reason=>{if(active)setError(reason instanceof Error?reason.message:'Erro ao abrir planejamento.');})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[ownerId,scope,cloud]);
  async function synchronize(force=false){
    if(!cloud||(!cloudEnabled&&!force))return;
    if(syncPromise.current)return syncPromise.current;
    setCloudBusy(true);setCloudError('');setCloudNotice('');
    const startedOwner=ownerId;
    const task=(async()=>{
      try{
        if(typeof navigator!=='undefined'&&navigator.onLine===false)
          throw new Error('Sem conexão. O Planejamento continua salvo neste navegador.');
        const result=await syncPlanningCloud(startedOwner,cloud,scope);
        if(currentOwner.current!==startedOwner)return;
        setPlan(result.plan);
        setCloudNotice(result.changedLocally?'Alterações locais durante o envio foram preservadas; confira novamente para sincronizá-las.':'Planejamento conferido na nuvem (versão '+result.cloudRevision+').');
      }catch(error){
        if(currentOwner.current===startedOwner)
          setCloudError(error instanceof Error?error.message:'Falha na sincronização; dados locais preservados.');
      }finally{
        if(currentOwner.current===startedOwner)setCloudBusy(false);
      }
    })();
    syncPromise.current=task;
    try{await task;}finally{if(syncPromise.current===task)syncPromise.current=null;}
  }
  async function enableCloud(){
    if(!cloud||busy||loading)return;
    if(!window.confirm('Sincronizar metas e anotações pessoais com sua conta NEXO Bank? Os dados serão enviados ao Supabase autorizado; não são criptografados ponta a ponta. O livro-caixa e os saldos não serão modificados. Faça uma cópia de segurança antes de continuar.'))return;
    try{
      await setPlanningCloudEnabled(ownerId,true,scope);
      setCloudEnabled(true);
      await synchronize(true);
    }catch(error){setCloudError(error instanceof Error?error.message:'Não foi possível ativar a sincronização.');}
  }
  async function disableCloud(){
    setCloudError('');setCloudNotice('');
    try{
      await setPlanningCloudEnabled(ownerId,false,scope);
      setCloudEnabled(false);
      setCloudNotice('Sincronização pausada neste navegador. A cópia já enviada ao servidor não foi apagada.');
    }catch(error){setCloudError(error instanceof Error?error.message:'Não foi possível pausar.');}
  }
  useEffect(()=>{
    if(!cloud||!cloudEnabled||loading)return;
    const sync=()=>{if(document.visibilityState==='visible'&&navigator.onLine!==false)void synchronize();};
    sync();
    const interval=window.setInterval(sync,60_000);
    window.addEventListener('online',sync);
    window.addEventListener('focus',sync);
    document.addEventListener('visibilitychange',sync);
    return()=>{
      window.clearInterval(interval);
      window.removeEventListener('online',sync);
      window.removeEventListener('focus',sync);
      document.removeEventListener('visibilitychange',sync);
    };
  },[cloud,cloudEnabled,loading,ownerId,scope]);
  const change:Editor=async(transform)=>{
    if(busy)throw new Error('Aguarde a operação em andamento.');
    setBusy(true);setError('');setNotice('');
    try{
      const updated=await mutatePlanning(ownerId,previous=>{
        const next=transform(previous);
        return {...next,revision:previous.revision+1};
      },scope);
      setPlan(updated);setNotice('Planejamento salvo neste navegador.'+(cloudEnabled?' Sincronização em andamento, quando conectado.':''));
      if(cloud&&cloudEnabled)void synchronize();
    }catch(e){
      const message=e instanceof Error?e.message:'Não foi possível salvar.';
      setError(message);throw e;
    }finally{setBusy(false);}
  };
  async function loadBackup(event:ChangeEvent<HTMLInputElement>){
    const file=event.currentTarget.files?.[0];
    event.currentTarget.value='';
    if(!file)return;
    if(scope){setError('Importações de planejamento sem vínculo de geração estão suspensas.');return;}
    if(file.size>1_500_000){setError('Cópia excede 1,5 MB.');return;}
    if(!window.confirm('Importar planejamento? Novos registros serão acrescentados; conflitos serão bloqueados. Isto não importa lançamentos bancários.'))return;
    setBusy(true);setError('');
    try{
      const contents=await file.text();
      const source=isEncryptedPlanningBackup(contents)
        ? JSON.stringify(await decryptPlanningBackup(contents,backupPassword))
        : contents;
      const updated=await importPlanning(ownerId,source,scope);
      setPlan(updated);setBackupPassword('');setNotice('Planejamento importado sem substituir registros conflitantes.');
      if(cloud&&cloudEnabled)void synchronize();
    }catch(e){setError(e instanceof Error?e.message:'Importação inválida.');}
    finally{setBusy(false);}
  }
  function downloadFile(json:string,filename:string){
    const url=URL.createObjectURL(new Blob([json],{type:'application/json;charset=utf-8'}));
    const anchor=document.createElement('a');anchor.href=url;anchor.download=filename;
    document.body.append(anchor);anchor.click();anchor.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  function download(){
    try{
      downloadFile(exportPlanning(plan),'atlas-planejamento-sem-senha-'+new Date().toISOString().slice(0,10)+'.json');
      setNotice('Cópia sem senha exportada: o arquivo contém informações sensíveis. Guarde em local privado.');
    }catch(e){setError(e instanceof Error?e.message:'Não foi possível exportar.');}
  }
  async function downloadProtected(){
    if(busy||loading)return;
    setBusy(true);setError('');setNotice('');
    try{
      const encrypted=await encryptPlanningBackup(plan,backupPassword);
      downloadFile(encrypted,'atlas-planejamento-protegido-'+new Date().toISOString().slice(0,10)+'.json');
      setBackupPassword('');
      setNotice('Cópia criptografada exportada. Guarde a senha separadamente: sem ela não é possível recuperar o arquivo.');
    }catch(e){setError(e instanceof Error?e.message:'Não foi possível proteger a cópia.');}
    finally{setBusy(false);}
  }
  const onFailure=(reason:unknown)=>setError(reason instanceof Error?reason.message:'Não foi possível validar o formulário.');
  const phone=usePhone();
  const tabs:{id:PersonalPlanningTab;label:string}[]=[
    {id:'goals',label:'Metas'}, {id:'recurrences',label:'Recorrências'},
    {id:'shared',label:'Compartilhadas'}, {id:'obligations',label:'Obrigações'},
    {id:'rules',label:'Classificação'}, {id:'necessities',label:'Necessidade'}, {id:'accounts',label:'Contas'}
  ];
  const syncBody=<>
    <p className="form-note" role="status"><strong>{cloud&&cloudEnabled?'Sincronização do Planejamento autorizada.':'Planejamento salvo neste navegador.'}</strong> {cloud&&cloudEnabled?'As alterações são conferidas ao conectar, abrir ou editar. Conflitos não são sobrescritos.':'O Planejamento não acompanha automaticamente outros aparelhos sem ativar a opção de nuvem.'} Não está incluído no backup financeiro do extrato.</p>
    {cloud?<section className="planning-cloud-panel" aria-label="Sincronização do Planejamento">
      <h2>Planejamento entre dispositivos</h2>
      <p>Somente metas, recorrências e anotações. Nenhuma movimentação financeira será criada. O Supabase protege o acesso por conta, mas este recurso não oferece criptografia ponta a ponta.</p>
      {cloudEnabled?<div className="planning-backup">
        <button className="button button--primary" type="button" disabled={cloudBusy||loading} onClick={()=>void synchronize(true)}>{cloudBusy?'Conferindo…':'Sincronizar planejamento agora'}</button>
        <button className="button button--secondary" type="button" onClick={()=>void disableCloud()}>Pausar sincronização neste navegador</button>
      </div>:<button className="button button--secondary" type="button" disabled={loading} onClick={()=>void enableCloud()}>Ativar sincronização do Planejamento</button>}
      {cloudNotice?<p role="status">{cloudNotice}</p>:null}
      
    </section>:null}
    <section className="planning-cloud-panel" aria-label="Cópias de segurança do planejamento"><h2>Cópias de segurança</h2><p className="form-note">A cópia protegida usa AES-GCM com senha e pode ser levada a outro aparelho. Isto <strong>não</strong> criptografa o IndexedDB deste navegador nem ativa sincronização automática. Guarde a senha: não é possível redefini-la pelo NEXO Bank.</p>
    <label className="planning-backup-passphrase">Senha da cópia protegida (mínimo de 12 caracteres)
      <input type="password" autoComplete="new-password" value={backupPassword} maxLength={256} onChange={e=>setBackupPassword(e.target.value)} placeholder="Use uma senha forte; não será armazenada"/>
    </label>
    <div className="planning-backup">
      <button type="button" className="button button--primary" disabled={busy||loading||backupPassword.length<12} onClick={()=>void downloadProtected()}>Exportar cópia criptografada</button>
      <label className="button button--ghost">Importar cópia (com ou sem senha)<input type="file" accept=".json,application/json" onChange={event=>void loadBackup(event)} disabled={busy||loading||!!scope} /></label>
      <button type="button" className="button button--secondary" disabled={busy||loading} onClick={download}>Exportar sem senha</button>
    </div></section>
    </>;
  return <FoldFeedback.Provider value={{error,notice}}><section className={section?(phone?"planning-embedded nx-phone nx-planning":"planning-embedded"):"page-content planning-page"} aria-label="Anotações e planejamento pessoal">
    {!section?<div className="page-heading"><div><h1>Planejamento financeiro</h1></div></div>:null}
    {phone?null:<details className="planning-data-details" open={openBackup||undefined}><summary>Sincronização e cópias do planejamento</summary>{syncBody}</details>}
    {cloudError?<p className="form-error" role="alert">{cloudError} Confira as opções de sincronização e exporte o planejamento antes de tentar resolver conflitos.</p>:null}
    {error?<p className="form-error" role="alert">{error}</p>:null}
    {notice?<p role="status">{notice}</p>:null}
    {loading?<p role="status">Carregando planejamento local…</p>:<>{!section?<div className="planning-tabs" role="tablist" aria-label="Áreas do planejamento"><TabMark/>
      {tabs.map(item=><button type="button" role="tab" aria-selected={tab===item.id} className={tab===item.id?'is-active':''} key={item.id} onClick={()=>setTab(item.id)}>{item.label}</button>)}
    </div>:null}
    {tab==='investments'?<><Fold title="Simulador de investimentos" subtitle="Hipóteses, não são saldos" icon={Calculator} color="var(--nexo-cat-transporte)"><InvestmentPlanSimulator plan={plan}/></Fold><Goals plan={plan} accounts={accounts} ledger={ledger} change={change} busy={busy} onFailure={onFailure}/></>:null}
    {tab==='goals'?<Goals plan={plan} accounts={accounts} ledger={ledger} change={change} busy={busy} onFailure={onFailure}/>:null}
    {tab==='recurrences'?<Recurrences months={projectionMonths} plan={plan} categories={categories} change={change} busy={busy} onFailure={onFailure}/>:null}
    {tab==='shared'?<Shared plan={plan} ledger={ledger} change={change} busy={busy} onFailure={onFailure}/>:null}
    {tab==='obligations'?<Obligations plan={plan} change={change} busy={busy} onFailure={onFailure}/>:null}
    {tab==='rules'?<Rules plan={plan} categories={categories} change={change} busy={busy} onFailure={onFailure}/>:null}
    {tab==='necessities'?<EventNeeds plan={plan} ledger={ledger} change={change} busy={busy} onFailure={onFailure}/>:null}
    {tab==='accounts'?<><NetWorthPanel plan={plan} ledger={ledger} change={change} busy={busy} onFailure={onFailure}/><AccountPreferences plan={plan} accounts={accounts} change={change} busy={busy} onFailure={onFailure}/></>:null}
    </>}
    {phone?<Fold title="Sincronização e cópias do planejamento" subtitle="Planejamento" icon={Cloud} defaultOpen={openBackup}>{syncBody}</Fold>:null}
  </section></FoldFeedback.Provider>;
}

function PlanningRecordGroups<T>({items,hasValue,render,emptyLabel}:{items:T[];hasValue:(item:T)=>boolean;render:(item:T)=>ReactNode;emptyLabel:string}){
  const populated=items.filter(hasValue),remaining=items.filter(item=>!hasValue(item));
  return <div className="planning-records">{populated.map(render)}{remaining.length>0?<details className="planning-edit" open={populated.length===0||undefined}><summary>{emptyLabel} · {remaining.length}</summary><div className="planning-records">{remaining.map(render)}</div></details>:null}</div>;
}

function Goals({plan,accounts,ledger,change,busy,onFailure}:{plan:FinancialPlan;accounts:Account[];ledger:LocalFinancialState;change:Editor;busy:boolean;onFailure:(reason:unknown)=>void}){
  const [name,setName]=useState('');
  const [target,setTarget]=useState('');
  const [deadline,setDeadline]=useState('');
  const [priority,setPriority]=useState<Goal['priority']>('unset');
  const [selected,setSelected]=useState('');
  const [accountId,setAccountId]=useState('');
  const [allocation,setAllocation]=useState('');
  const free=accounts.filter(a=>a.availability==='free'&&hasReconciledOpeningBalance(ledger,a.id));
  const phone=usePhone(),activeGoals=plan.goals.filter(g=>g.status==='active');
  const saved=activeGoals.reduce((sum,g)=>sum+sumGoalAllocations(g),0),targets=activeGoals.reduce((sum,g)=>sum+(g.targetCents??0),0);
  async function addGoal(){
    const title=name.trim();if(!title)throw new TypeError('Informe o nome da meta.');
    const value=cents(target,true);
    await change(prev=>{
      if(prev.goals.some(g=>same(g.name,title)))throw new TypeError('Esta meta já existe.');
      return {...prev,goals:[...prev.goals,{id:crypto.randomUUID(),name:title,targetCents:value,deadline:deadline||null,priority,status:'active',allocations:[]}]};
    });
    setName('');setTarget('');setDeadline('');
  }
  async function allocate(){
    const value=cents(allocation);
    if(value===null||!accountId||!selected)throw new TypeError('Escolha uma meta, conta e valor.');
    const account=free.find(a=>a.id===accountId);
    if(!account)throw new TypeError('Somente contas livres com saldo conciliado podem ser usadas.');
    const bankCents=calculateAccountBalance(ledger,accountId);
    if(bankCents>BigInt(Number.MAX_SAFE_INTEGER))throw new TypeError('Saldo fora do limite de cálculo.');
    await change(prev=>{
      if(!canReserve(prev,accountId,value,Number(bankCents)))throw new TypeError('Reserva maior que o dinheiro livre não reservado nesta conta.');
      const targetGoal=prev.goals.find(g=>g.id===selected);
      if(!targetGoal||targetGoal.status!=='active')throw new TypeError('Meta não está ativa.');
      return {...prev,goals:updateItem(prev.goals,selected,g=>({...g,allocations:[...g.allocations,{
        id:crypto.randomUUID(),accountId,cents:value,on:new Date().toISOString().slice(0,10)
      }]}))};
    });
    setAllocation('');
  }
  return <section className="planning-section" aria-labelledby="planning-goals">
    <div className="section-heading"><div className={phone?'sr-only':undefined}><p className="section-kicker">Objetivos financeiros</p><h2 id="planning-goals">Metas financeiras</h2></div></div>
    {phone?<Hero label="Guardado nas metas" value={money(saved)} sub={'de '+money(targets)+' · '+activeGoals.length+' ativa(s) · '+plan.goals.length+' cadastrada(s)'}/>:<>
    <div className="forecast-grid"><div><span>Metas cadastradas</span><strong>{plan.goals.length}</strong></div><div><span>Metas ativas</span><strong>{plan.goals.filter(g=>g.status==='active').length}</strong></div><div><span>Reservas vinculadas</span><strong>{money(plan.goals.reduce((sum,g)=>sum+sumGoalAllocations(g),0))}</strong></div></div>
    <p className="form-note">O total de reservas vinculadas inclui apenas registros deste planejamento. Valores mantidos fora do sistema podem não estar informados.</p>
    <p className="form-note">Uma reserva é uma anotação vinculada a uma conta existente, não uma movimentação. O sistema limita a soma das reservas ao saldo conciliado das contas livres.</p>
    </>}
    {phone?<Fold primary title="Nova meta" subtitle="Anotação, não move dinheiro"><div className="planning-presets" aria-label="Nomes sugeridos">{proposedGoals.map(n=><button key={n} type="button" onClick={()=>setName(n)}>{n}</button>)}</div>
    <div className="planning-grid">
      <label>Nome da meta<input value={name} onChange={e=>setName(e.target.value)} maxLength={200}/></label>
      <label>Valor-alvo (opcional)<input inputMode="decimal" placeholder="Desconhecido" value={target} onChange={e=>setTarget(e.target.value)}/></label>
      <NexoDateField label="Prazo (opcional)" value={deadline} onChange={setDeadline}/>
      <label>Prioridade<NexoSelect aria-label="Prioridade da nova meta" value={priority} onChange={e=>setPriority(e.target.value as Goal['priority'])}><option value="unset">A definir</option><option value="high">Alta</option><option value="medium">Média</option><option value="low">Baixa</option></NexoSelect></label>
    </div>
    <button type="button" className="button button--primary" disabled={busy||!name.trim()} onClick={()=>void addGoal().catch(onFailure)}>Adicionar meta</button>
    <p className="form-note">O total de reservas vinculadas inclui apenas registros deste planejamento. Valores mantidos fora do sistema podem não estar informados.</p>
    <p className="form-note">Uma reserva é uma anotação vinculada a uma conta existente, não uma movimentação. O sistema limita a soma das reservas ao saldo conciliado das contas livres.</p></Fold>:<details className="planning-edit"><summary>Adicionar nova meta</summary><div className="planning-presets" aria-label="Nomes sugeridos">{proposedGoals.map(n=><button key={n} type="button" onClick={()=>setName(n)}>{n}</button>)}</div>
    <div className="planning-grid">
      <label>Nome da meta<input value={name} onChange={e=>setName(e.target.value)} maxLength={200}/></label>
      <label>Valor-alvo (opcional)<input inputMode="decimal" placeholder="Desconhecido" value={target} onChange={e=>setTarget(e.target.value)}/></label>
      <NexoDateField label="Prazo (opcional)" value={deadline} onChange={setDeadline}/>
      <label>Prioridade<NexoSelect aria-label="Prioridade da nova meta" value={priority} onChange={e=>setPriority(e.target.value as Goal['priority'])}><option value="unset">A definir</option><option value="high">Alta</option><option value="medium">Média</option><option value="low">Baixa</option></NexoSelect></label>
    </div>
    <button type="button" className="button button--primary" disabled={busy||!name.trim()} onClick={()=>void addGoal().catch(onFailure)}>Adicionar meta</button></details>}
    <PlanningRecordGroups items={plan.goals} hasValue={goal=>(goal.targetCents!==null&&goal.targetCents!==0)||goal.allocations.length>0} emptyLabel="Metas sem valor ou reserva" render={goal=>{
      const allocated=sumGoalAllocations(goal);
      return <article data-nexo-record={goal.id} className="planning-record" key={goal.id}><div><strong>{goal.name}</strong><p>Reserva vinculada: {goal.allocations.length===0?'Sem registros':money(allocated)} · Alvo: {money(goal.targetCents)} · {goal.deadline??'Sem prazo'}</p><small>{goal.allocations.length} registro(s) de reserva · prioridade {priorityLabel[goal.priority]}</small>{goal.targetCents!==null&&goal.targetCents>0&&<div className="planning-history"><progress aria-label={'Progresso das reservas '+goal.name} max={100} value={Math.min(100,allocated/goal.targetCents*100)}/><small>{Math.min(100,allocated/goal.targetCents*100).toLocaleString('pt-BR',{maximumFractionDigits:1})}% do objetivo em reservas vinculadas</small>{same(goal.name,'Reserva de emergência')&&goal.targetCents===300000?<div aria-label="Marcos da reserva de emergência">{[50000,150000,300000].map(m=><small key={m}>{allocated>=m?'✓ ':''}{money(m)} · {allocated>=m?'Atingido':'A atingir'}</small>)}</div>:null}</div>}<div className="planning-history">{goal.allocations.map(a=><div key={a.id}><small>{a.on}: {money(a.cents)} · {accounts.find(account=>account.id===a.accountId)?.name??'Conta não encontrada'} {a.canceledAt?'· Cancelada em '+a.canceledAt:''}</small>{!a.canceledAt?<button type="button" className="text-button" disabled={busy} onClick={()=>void change(prev=>({...prev,goals:updateItem(prev.goals,goal.id,g=>({...g,allocations:updateItem(g.allocations,a.id,old=>({...old,canceledAt:new Date().toISOString().slice(0,10)}))}))})).catch(onFailure)}>Cancelar reserva</button>:null}</div>)}</div></div>
        <label>Estado<NexoSelect aria-label={'Estado '+goal.name} value={goal.status} disabled={busy} onChange={e=>void change(prev=>({...prev,goals:updateItem(prev.goals,goal.id,g=>({...g,status:e.target.value as Goal['status']}))})).catch(onFailure)}><option value="active">Ativa</option><option value="paused">Pausada</option><option value="completed">Concluída</option></NexoSelect></label>
        <GoalEditor key={goalEditVersion(goal)} goal={goal} change={change} busy={busy} onFailure={onFailure}/>
    </article>;
    }}/>
    {plan.goals.some(g=>g.status==='active')?<Fold title="Reservar valor para uma meta" subtitle="Sem movimentar saldo" icon={PiggyBank} color="var(--accent)"><div className="planning-contribution"><h3>Reservar valor para uma meta</h3><div className="planning-grid">
      <label>Meta<NexoSelect value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Selecione</option>{plan.goals.filter(g=>g.status==='active').map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</NexoSelect></label>
      <label>Conta livre conciliada<NexoSelect variant="account" value={accountId} onChange={e=>setAccountId(e.target.value)}><option value="">Selecione</option>{free.map(a=><option data-nexo-kind={a.kind} value={a.id} key={a.id}>{a.name} · disponível para novas reservas: {money(Math.max(0,Number(calculateAccountBalance(ledger,a.id))-reservedForAccount(plan,a.id)))}</option>)}</NexoSelect></label>
      <label>Valor da reserva<input inputMode="decimal" value={allocation} onChange={e=>setAllocation(e.target.value)}/></label>
    </div><button type="button" className="button button--secondary" disabled={busy||!selected||!accountId||!allocation} onClick={()=>void allocate().catch(onFailure)}>Reservar sem movimentar saldo</button></div></Fold>:null}
  </section>;
}

function GoalEditor({goal,change,busy,onFailure}:{goal:Goal;change:Editor;busy:boolean;onFailure:(reason:unknown)=>void}){
  const [target,setTarget]=useState(goal.targetCents===null?'':String(goal.targetCents/100).replace('.',','));
  const [deadline,setDeadline]=useState(goal.deadline??'');
  const [priority,setPriority]=useState<Goal['priority']>(goal.priority);
  async function save(){
    const value=cents(target,true);
    await change(prev=>{
      const current=prev.goals.find(row=>row.id===goal.id);
      if(!current||goalEditVersion(current)!==goalEditVersion(goal))throw new Error('Esta meta foi atualizada em outro dispositivo. Sincronize ou reabra o planejamento antes de editar.');
      return {...prev,goals:updateItem(prev.goals,goal.id,row=>({...row,targetCents:value,deadline:deadline||null,priority}))};
    });
  }
  return <details className="planning-edit"><summary>Editar meta e prazo</summary>
    <div className="planning-grid">
      <label>Valor-alvo (vazio se desconhecido)<input inputMode="decimal" value={target} onChange={e=>setTarget(e.target.value)}/></label>
      <NexoDateField label="Prazo (opcional)" value={deadline} onChange={setDeadline}/>
      <label>Prioridade<NexoSelect aria-label="Prioridade da meta" value={priority} onChange={e=>setPriority(e.target.value as Goal['priority'])}><option value="unset">A definir</option><option value="high">Alta</option><option value="medium">Média</option><option value="low">Baixa</option></NexoSelect></label>
    </div>
    <button type="button" className="button button--secondary" disabled={busy} onClick={()=>void save().catch(onFailure)}>Salvar alterações da meta</button>
  </details>;
}

function Recurrences({months,plan,categories,change,busy,onFailure}:{months:number;plan:FinancialPlan;categories:Category[];change:Editor;busy:boolean;onFailure:(reason:unknown)=>void}){
  const [name,setName]=useState('');
  const [direction,setDirection]=useState<'income'|'expense'>('expense');
  const [amount,setAmount]=useState('');
  const [frequency,setFrequency]=useState<PlanFrequency>('monthly');
  const [intervalDays,setIntervalDays]=useState('30');
  const [day,setDay]=useState('');
  const [necessity,setNecessity]=useState<Importance>('optional');
  const [categoryId,setCategoryId]=useState('');
  const [shared,setShared]=useState(false);
  const phone=usePhone(),estimate=estimateMonthlyObligations(plan,months);
  async function add(){
    const title=name.trim();const value=cents(amount,true);
    if(!title)throw new TypeError('Informe a recorrência.');
    await change(prev=>{
      if(prev.recurrences.some(r=>same(r.name,title)&&r.direction===direction))throw new TypeError('Recorrência já cadastrada neste planejamento.');
      const next:PlannedRecurrence={
        id:crypto.randomUUID(),name:title,direction,cents:value,frequency,
        customIntervalDays:frequency==='custom'?Number(intervalDays):null,
        dueDay:day?Number(day):null,necessity:direction==='expense'?necessity:null,
        status:'draft',categoryId:categoryId||null,shared
      };
      return {...prev,recurrences:[...prev.recurrences,next]};
    });
    setName('');setAmount('');setDay('');
  }
  const form=<>
    <div className="planning-presets">{proposedRecurringNames.map(n=><button type="button" key={n} onClick={()=>setName(n)}>{n}</button>)}</div>
    <div className="planning-grid">
      <label>Descrição<input value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Tipo<NexoSelect value={direction} onChange={e=>{setDirection(e.target.value as 'income'|'expense');setCategoryId('')}}><option value="expense">Despesa prevista</option><option value="income">Receita prevista</option></NexoSelect></label>
      <label>Valor (opcional)<input placeholder="Sem confirmação" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
      <label>Frequência<NexoSelect value={frequency} onChange={e=>setFrequency(e.target.value as PlanFrequency)}>{Object.entries(frequencyLabel).map(([id,label])=><option key={id} value={id}>{label}</option>)}</NexoSelect></label>
      {frequency==='custom'?<label>Intervalo em dias<input type="number" min="1" max="3650" value={intervalDays} onChange={e=>setIntervalDays(e.target.value)}/></label>:null}
      <label>Dia da cobrança (opcional)<input type="number" min="1" max="31" value={day} onChange={e=>setDay(e.target.value)}/></label>
      {direction==='expense'?<label>Necessidade<NexoSelect value={necessity} onChange={e=>setNecessity(e.target.value as Importance)}>{Object.entries(necessityLabel).map(([id,label])=><option key={id} value={id}>{label}</option>)}</NexoSelect></label>:null}
      <label>Categoria (opcional)<NexoSelect variant="category" value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Não definida</option>{categories.filter(c=>c.kind===direction||c.kind==='both').map(c=><option data-nexo-kind={c.kind} key={c.id} value={c.id}>{c.name}</option>)}</NexoSelect></label>
      {direction==='expense'?<label className="planning-check"><input type="checkbox" checked={shared} onChange={e=>setShared(e.target.checked)}/>Despesa compartilhada</label>:null}
    </div>
    <button type="button" className="button button--primary" disabled={busy||!name.trim()} onClick={()=>void add().catch(onFailure)}>Salvar rascunho</button>
  </>;
  return <section className="planning-section"><h2 className={phone?'sr-only':undefined}>Recorrências planejadas</h2>
    {phone?<><Hero label="Cobranças por mês" value={formatBRL(estimate.monthlyCents)} sub={plan.recurrences.filter(r=>r.status==='active').length+' confirmada(s) · '+plan.recurrences.filter(r=>r.status==='draft').length+' rascunho(s)'}/>
      <Fold primary title="Nova recorrência" subtitle="Começa como rascunho. Não gera pagamento.">{form}</Fold></>:<><p className="form-note">Nenhuma recorrência daqui gera pagamentos, receitas ou cobranças no extrato. O estado inicial é rascunho, mesmo quando o valor foi informado.</p>{form}</>}
    <PlanningRecordGroups items={plan.recurrences} hasValue={item=>item.cents!==null&&item.cents!==0} emptyLabel="Recorrências sem valor registrado" render={item=><article data-nexo-record={item.id} key={item.id} className="planning-record nexo-recurrence-record"><div><div className="nexo-recurrence-heading"><strong>{item.name}</strong><span className="nexo-analysis-tag">{item.status==='active'?'Confirmada':item.status==='paused'?'Pausada':'Rascunho'}</span></div><p>{money(item.cents)} · {frequencyLabel[item.frequency]} · {item.dueDay?'dia '+item.dueDay:'vencimento desconhecido'} {item.shared?'· Compartilhada':''}</p><small>{item.direction==='income'?'Receita':item.necessity?'Despesa · '+necessityLabel[item.necessity]:'Despesa · necessidade a definir'} · somente planejamento</small>{item.status==='active'&&item.direction==='expense'&&item.frequency==='monthly'&&item.cents!==null?<details className="nexo-recurrence-detail"><summary>Detalhar estimativa</summary><p>{months} meses completos: <strong>{formatBRL(BigInt(item.cents)*BigInt(months))}</strong></p><small>Estimativa sem criar lançamento ou assumir pagamento.</small></details>:null}</div>
      <label>Estado<NexoSelect disabled={busy} value={item.status} onChange={e=>{const status=e.currentTarget.value as PlannedRecurrence['status'];void change(prev=>({...prev,recurrences:updateItem(prev.recurrences,item.id,row=>({...row,status}))})).catch(onFailure);}}><option value="draft">Rascunho</option><option value="active" disabled={item.cents===null}>Confirmada para planejar</option><option value="paused">Pausada</option></NexoSelect></label>
    </article>}/>
  </section>;
}

function Obligations({plan,change,busy,onFailure}:{plan:FinancialPlan;change:Editor;busy:boolean;onFailure:(reason:unknown)=>void}){
  const [name,setName]=useState('');
  const [amount,setAmount]=useState('');
  const [status,setStatus]=useState<PlannedObligation['status']>('needs_confirmation');
  const [dueDate,setDueDate]=useState('');
  const [notes,setNotes]=useState('');
  const phone=usePhone();
  async function add(){
    const title=name.trim();if(!title)throw new TypeError('Informe a obrigação.');
    await change(prev=>{
      if(prev.obligations.some(item=>same(item.name,title)))throw new TypeError('Obrigação já registrada no planejamento.');
      return {...prev,obligations:[...prev.obligations,{
        id:crypto.randomUUID(),name:title,cents:cents(amount,true),status,
        dueDate:dueDate||null,linkedEventId:null,notes
      }]};
    });
    setName('');setAmount('');setDueDate('');setNotes('');
  }
  const record=(item:PlannedObligation)=><article data-nexo-record={item.id} className="planning-record" key={item.id}><div><strong>{item.name}</strong><p>{money(item.cents)} · {item.dueDate??'Sem vencimento'} · {item.status==='historical'?'Histórico':item.status==='planned'?'Planejamento':'Pendente de confirmação'}</p><small>{item.notes}</small></div><label>Situação<NexoSelect value={item.status} disabled={busy} onChange={e=>void change(prev=>({...prev,obligations:updateItem(prev.obligations,item.id,row=>({...row,status:e.target.value as PlannedObligation['status']}))})).catch(onFailure)}><option value="needs_confirmation">Confirmar</option><option value="historical">Histórico</option><option value="planned">Planejado</option></NexoSelect></label></article>;
  const form=<>
    <p className="form-note">Apenas referências — sem criar dívida, cobrar ou marcar pagamento. Concilie com lançamentos comprovados antes de registrar quitação no extrato.</p>
    <div className="planning-grid">
      <label>Descrição<input value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Valor (opcional)<input value={amount} inputMode="decimal" onChange={e=>setAmount(e.target.value)}/></label>
      <label>Situação<NexoSelect value={status} onChange={e=>setStatus(e.target.value as PlannedObligation['status'])}><option value="needs_confirmation">Precisa confirmar</option><option value="historical">Referência histórica</option><option value="planned">Planejamento futuro</option></NexoSelect></label>
      <NexoDateField label="Vencimento (opcional)" value={dueDate} onChange={setDueDate}/>
      <label>Observações<input value={notes} maxLength={1000} onChange={e=>setNotes(e.target.value)}/></label>
    </div>
    <button type="button" className="button button--primary" disabled={busy||!name.trim()} onClick={()=>void add().catch(onFailure)}>Registrar referência</button>
  </>;
  return <section className="planning-section"><h2 className={phone?'sr-only':undefined}>Obrigações e referências históricas</h2>
    {phone?<Fold title="Obrigações antigas" subtitle="Registrar referência" icon={History} color="var(--nexo-cat-lazer)">{form}<PlanningRecordGroups items={plan.obligations} hasValue={item=>item.cents!==null&&item.cents!==0} emptyLabel="Obrigações sem valor registrado" render={record}/></Fold>:<>{form}<PlanningRecordGroups items={plan.obligations} hasValue={item=>item.cents!==null&&item.cents!==0} emptyLabel="Obrigações sem valor registrado" render={record}/></>}
  </section>;
}

function Shared({plan,ledger,change,busy,onFailure}:{plan:FinancialPlan;ledger:LocalFinancialState;change:Editor;busy:boolean;onFailure:(reason:unknown)=>void}){
  const [name,setName]=useState('');
  const [total,setTotal]=useState('');
  const [personal,setPersonal]=useState('');
  const [participants,setParticipants]=useState('');
  const [selected,setSelected]=useState('');
  const [person,setPerson]=useState('');
  const [contribution,setContribution]=useState('');
  const [splitMode,setSplitMode]=useState<'none'|'equal'|'custom'>('none');
  const [shares,setShares]=useState<Record<string,string>>({});
  const [linkExpense,setLinkExpense]=useState('');
  const [linkContribution,setLinkContribution]=useState('');
  const [linkRefund,setLinkRefund]=useState('');
  const [expenseId,setExpenseId]=useState('');
  const [refundId,setRefundId]=useState('');
  const phone=usePhone();
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const expenses=sharedLedgerEvents(ledger,plan.ownerId,'expense',today),refunds=sharedLedgerEvents(ledger,plan.ownerId,'income',today);
  async function add(){
    const title=name.trim(),totalCents=cents(total),personalCents=cents(personal,true)??0;
    if(!title||totalCents===null||personalCents>totalCents)throw new TypeError('Informe valores válidos e participação pessoal menor ou igual ao total.');
    const names=participants.split(',').map(x=>x.trim()).filter(Boolean);
    if(!names.length||new Set(names).size!==names.length)throw new TypeError('Informe participantes distintos, separados por vírgulas.');
    const participantShares=splitMode==='custom'?names.map(participant=>({participant,cents:Number(parseBRL(shares[participant]??''))})):undefined;
    if(expenseId&&!expenses.some(e=>e.id===expenseId&&e.amountCents===BigInt(totalCents)))throw new TypeError('A despesa vinculada deve corresponder ao valor total confirmado.');
    await change(prev=>{
      if(prev.shared.some(x=>same(x.name,title)))throw new TypeError('Compartilhamento já cadastrado.');
      const item:SharedExpense={id:crypto.randomUUID(),name:title,totalCents,personalCents,participants:names,contributions:[],carriedCreditCents:0,status:'active',equalSplit:splitMode==='equal',...(participantShares?{participantShares}:{}),...(expenseId?{linkedExpenseId:expenseId}:{})};
      return {...prev,shared:[...prev.shared,item]};
    });
    setName('');setTotal('');setPersonal('');setParticipants('');setExpenseId('');setSplitMode('none');setShares({});
  }
  async function addContribution(){
    const amount=cents(contribution);
    const linked=refunds.find(e=>e.id===refundId);
    if(refundId&&(!linked||linked.amountCents!==BigInt(amount??0)))throw new TypeError('O reembolso vinculado deve corresponder ao valor recebido.');
    if(!selected||!person||amount===null)throw new TypeError('Informe o pagamento recebido e o participante.');
    await change(prev=>{
      const existing=prev.shared.find(s=>s.id===selected);
      if(!existing||!existing.participants.includes(person))throw new TypeError('Participante não pertence ao compartilhamento.');
      return {...prev,shared:updateItem(prev.shared,selected,row=>({...row,contributions:[...row.contributions,{
        id:crypto.randomUUID(),participant:person,cents:amount,on:today,...(linked?{linkedEventId:linked.id}:{})
      }]}))};
    });
    setContribution('');setRefundId('');
  }
  const active=plan.shared.find(s=>s.id===selected);
  const participantNames=[...new Set(participants.split(',').map(x=>x.trim()).filter(Boolean))];
  async function attachExpense(){if(!active||!expenses.some(e=>e.id===linkExpense&&e.amountCents===BigInt(active.totalCents)))throw new TypeError('Selecione despesa liquidada de mesmo valor.');await change(prev=>({...prev,shared:updateItem(prev.shared,active.id,row=>({...row,linkedExpenseId:linkExpense}))}));setLinkExpense('');}
  async function attachRefund(){const annotation=active?.contributions.find(c=>c.id===linkContribution&&!c.canceledAt&&!c.linkedEventId);if(!active||!annotation||!refunds.some(e=>e.id===linkRefund&&e.amountCents===BigInt(annotation.cents)))throw new TypeError('Selecione reembolso liquidado de mesmo valor.');await change(prev=>({...prev,shared:updateItem(prev.shared,active.id,row=>({...row,contributions:updateItem(row.contributions,annotation.id,c=>{if(c.canceledAt||c.linkedEventId)throw new Error('Anotação alterada; confira novamente.');return {...c,linkedEventId:linkRefund};})}))}));setLinkContribution('');setLinkRefund('');}
  const pending=plan.shared.reduce((sum,row)=>sum+sharedSummary(row).pendingCents,0);
  const form=<>
    <div className="planning-grid">
      <label>Assinatura/despesa<input value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Valor total<input inputMode="decimal" value={total} onChange={e=>setTotal(e.target.value)}/></label>
      <label>Minha parte (vazio = R$ 0,00)<input inputMode="decimal" value={personal} onChange={e=>setPersonal(e.target.value)}/></label>
      <label>Participantes (separados por vírgulas)<input value={participants} onChange={e=>setParticipants(e.target.value)}/></label>
      <label>Despesa original (opcional)<NexoSelect value={expenseId} onChange={e=>{setExpenseId(e.target.value);const item=expenses.find(x=>x.id===e.target.value);if(item)setTotal(formatBRL(item.amountCents));}}><option value="">Sem vínculo</option>{expenses.filter(e=>!plan.shared.some(s=>s.linkedExpenseId===e.id)).map(e=><option key={e.id} value={e.id}>{e.competenceDate} · {e.description} · {formatBRL(e.amountCents)}</option>)}</NexoSelect></label>
      <label>Rateio da parte de terceiros<NexoSelect value={splitMode} onChange={e=>setSplitMode(e.target.value as typeof splitMode)}><option value="none">Somente controle total</option><option value="equal">Divisão igual</option><option value="custom">Valores personalizados</option></NexoSelect></label>
      {splitMode==='custom'?participantNames.map(p=><label key={p}>Parte de {p} (R$)<input inputMode="decimal" value={shares[p]??''} onChange={e=>setShares(prev=>({...prev,[p]:e.target.value}))}/></label>):null}
    </div>
    <button type="button" className="button button--primary" disabled={busy||!name.trim()||!total} onClick={()=>void add().catch(onFailure)}>Criar controle compartilhado</button>
  </>;
  const contributions=active?<div className="planning-contribution"><h3>Registrar contribuição: {active.name}</h3>
      <div className="planning-grid"><label>Participante<NexoSelect value={person} onChange={e=>setPerson(e.target.value)}><option value="">Selecione</option>{active.participants.map(p=><option key={p} value={p}>{p}</option>)}</NexoSelect></label>
      <label>Valor recebido<input inputMode="decimal" value={contribution} onChange={e=>setContribution(e.target.value)}/></label><label>Reembolso no extrato (opcional)<NexoSelect value={refundId} onChange={e=>{setRefundId(e.target.value);const item=refunds.find(x=>x.id===e.target.value);if(item)setContribution(formatBRL(item.amountCents));}}><option value="">Somente anotação</option>{refunds.filter(e=>!plan.shared.some(s=>s.contributions.some(c=>!c.canceledAt&&c.linkedEventId===e.id))).map(e=><option key={e.id} value={e.id}>{e.competenceDate} · {e.description} · {formatBRL(e.amountCents)}</option>)}</NexoSelect></label></div>
      <button className="button button--secondary" type="button" disabled={busy||!person||!contribution} onClick={()=>void addContribution().catch(onFailure)}>{refundId?'Vincular reembolso existente':'Registrar somente no controle compartilhado'}</button>
      <details><summary>Vincular registros anteriores ao extrato</summary><div className="planning-grid"><label>Despesa original de mesmo valor<NexoSelect value={linkExpense} onChange={e=>setLinkExpense(e.target.value)}><option value="">Selecione</option>{expenses.filter(e=>e.amountCents===BigInt(active.totalCents)&&!plan.shared.some(s=>s.id!==active.id&&s.linkedExpenseId===e.id)).map(e=><option key={e.id} value={e.id}>{e.competenceDate} · {e.description} · {formatBRL(e.amountCents)}</option>)}</NexoSelect></label><button type="button" className="button button--secondary" disabled={busy||!linkExpense} onClick={()=>void attachExpense().catch(onFailure)}>Conferir despesa original</button><label>Anotação sem vínculo<NexoSelect value={linkContribution} onChange={e=>{setLinkContribution(e.target.value);setLinkRefund('');}}><option value="">Selecione</option>{active.contributions.filter(c=>!c.canceledAt&&!c.linkedEventId).map(c=><option key={c.id} value={c.id}>{c.participant} · {money(c.cents)} · {c.on}</option>)}</NexoSelect></label><label>Recebimento de mesmo valor<NexoSelect value={linkRefund} onChange={e=>setLinkRefund(e.target.value)}><option value="">Selecione</option>{refunds.filter(e=>active.contributions.some(c=>c.id===linkContribution&&BigInt(c.cents)===e.amountCents)&&!plan.shared.some(s=>s.contributions.some(c=>!c.canceledAt&&c.linkedEventId===e.id))).map(e=><option key={e.id} value={e.id}>{e.competenceDate} · {e.description}</option>)}</NexoSelect></label><button type="button" className="button button--secondary" disabled={busy||!linkContribution||!linkRefund} onClick={()=>void attachRefund().catch(onFailure)}>Vincular anotação existente</button></div></details>
      <ul>{active.contributions.map(c=><li key={c.id}>{c.participant}: {money(c.cents)} em {c.on} {c.linkedEventId?'· Vinculado ao extrato ':''}{c.canceledAt?'(anulado em '+c.canceledAt+')':<button className="text-button" type="button" disabled={busy} onClick={()=>void change(prev=>({...prev,shared:updateItem(prev.shared,active.id,row=>({...row,contributions:updateItem(row.contributions,c.id,old=>({...old,canceledAt:new Date().toISOString().slice(0,10)}))}))})).catch(onFailure)}>Anular anotação</button>}</li>)}</ul>
    </div>:null;
  return <section className="planning-section"><h2 className={phone?'sr-only':undefined}>Despesas compartilhadas</h2>
    {phone?<><Hero label="A receber de outras pessoas" value={money(pending)} sub={plan.shared.length+' conta(s) dividida(s) · não é renda sua'}/>
      <Fold primary title="Dividir uma despesa" subtitle="Não cria lançamento no banco">{form}<p className="form-note">Contribuições de outras pessoas são dinheiro administrado para terceiros e <strong>não são renda pessoal</strong>. Registros daqui não criam transações bancárias. Vínculos são opcionais e conferem lançamentos já realizados; as anotações manuais continuam separadas do caixa. O rateio igual não distribui o crédito anterior do grupo.</p></Fold></>:<><p className="form-note">Contribuições de outras pessoas são dinheiro administrado para terceiros e <strong>não são renda pessoal</strong>. Registros daqui não criam transações bancárias. Vínculos são opcionais e conferem lançamentos já realizados; as anotações manuais continuam separadas do caixa. O rateio igual não distribui o crédito anterior do grupo.</p>{form}</>}
    <div className="planning-records">{plan.shared.map(row=>{
      const summary=sharedSummary(row),check=sharedLedgerCheck(row,expenses,refunds);
      return <article className="planning-record" key={row.id}><div><strong>{row.name}</strong><p>Total {money(row.totalCents)} · Minha parte {money(row.personalCents)}</p><small>Recebido {money(summary.receivedCents)} · Pendente {money(summary.pendingCents)} · Crédito excedente {money(summary.surplusCents)}</small><p>Reembolsos conferidos no extrato: {formatBRL(check.verifiedCents)}. {row.linkedExpenseId?(check.invalidExpense?'Despesa vinculada precisa de revisão.':'Despesa original conferida.'):'Sem vínculo com despesa original.'} {check.invalidCount?check.invalidCount+' vínculo(s) de reembolso precisa(m) de revisão.':''}</p>{equalParticipantShares(row).map(s=><p key={s.participant}>{s.participant}: parte {formatBRL(s.expected)} · anotado {formatBRL(s.received)} · pendente {formatBRL(s.pending)}</p>)}</div>
      <button className="button button--ghost" type="button" onClick={()=>{setSelected(row.id);setPerson('');setContribution('');setRefundId('');setLinkExpense('');setLinkContribution('');setLinkRefund('')}}>Contribuições</button></article>;
    })}</div>
    {phone?(active?<Sheet title={'Contribuições: '+active.name} onClose={()=>setSelected('')}><div className="nx-plan-sheet">{contributions}</div></Sheet>:null):contributions}
  </section>;
}

function Rules({plan,categories,change,busy,onFailure}:{plan:FinancialPlan;categories:Category[];change:Editor;busy:boolean;onFailure:(reason:unknown)=>void}){
  const [identifierType,setIdentifierType]=useState<ApprovedRule['identifierType']>('merchant_id');
  const [identifier,setIdentifier]=useState('');
  const [categoryId,setCategoryId]=useState('');
  const [ack,setAck]=useState(false);
  const phone=usePhone();
  async function add(){
    if(!ack||!identifier.trim()||!categoryId)throw new TypeError('Confirme o identificador estável e a categoria.');
    await change(prev=>{
      if(prev.rules.some(r=>r.identifierType===identifierType&&r.identifier===identifier.trim()))
        throw new TypeError('Já existe regra para esse identificador.');
      return {...prev,rules:[...prev.rules,{
        id:crypto.randomUUID(),identifierType,identifier:identifier.trim(),
        categoryId,approvedAt:new Date().toISOString().slice(0,10),enabled:true
      }]};
    });
    setIdentifier('');setAck(false);
  }
  const form=<>
    <div className="planning-grid">
      <label>Tipo de identificação<NexoSelect value={identifierType} onChange={e=>setIdentifierType(e.target.value as ApprovedRule['identifierType'])}><option value="merchant_id">Identificador confiável do estabelecimento</option><option value="counterparty_id">Identificador confiável do destinatário</option></NexoSelect></label>
      <label>Identificador verificado<input value={identifier} onChange={e=>setIdentifier(e.target.value)} maxLength={160} placeholder="ID exato da origem autorizada"/></label>
      <label>Categoria<NexoSelect variant="category" value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Selecione</option>{categories.filter(c=>c.kind==='income'||c.kind==='expense'||c.kind==='both').map(c=><option data-nexo-kind={c.kind} key={c.id} value={c.id}>{c.name}</option>)}</NexoSelect></label>
    </div>
    <label className="planning-check"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>Eu conferi o identificador na origem e autorizo memorizar a categoria.</label>
    <button type="button" className="button button--primary" disabled={busy||!ack||!identifier.trim()||!categoryId} onClick={()=>void add().catch(onFailure)}>Memorizar regra</button>
  </>;
  return <section className="planning-section"><h2 className={phone?'sr-only':undefined}>Regras inteligentes aprovadas</h2>
    {phone?<><Hero label="Regras aprovadas" value={String(plan.rules.filter(r=>r.enabled).length)} sub="Não mudam lançamentos que já existem"/>
      <Fold primary title="Nova regra" subtitle="Só identificadores conferidos"><p className="form-note">Somente identificadores estáveis e verificados, nunca nomes parecidos. Estas regras ficam registradas para futura vinculação ao importador bancário; <strong>não alteram automaticamente os lançamentos atuais</strong>.</p>{form}</Fold></>:<><p className="form-note">Somente identificadores estáveis e verificados, nunca nomes parecidos. Estas regras ficam registradas para futura vinculação ao importador bancário; <strong>não alteram automaticamente os lançamentos atuais</strong>.</p>{form}</>}
    <div className="planning-records">{plan.rules.map(row=><article className="planning-record" key={row.id}><div><strong>{row.identifierType==='merchant_id'?'Estabelecimento':'Destinatário'}: {row.identifier}</strong><p>{categories.find(c=>c.id===row.categoryId)?.name??'Categoria não encontrada'} · autorizado em {row.approvedAt}</p></div>
      <label>Regra<NexoSelect value={row.enabled?'enabled':'disabled'} disabled={busy} onChange={e=>void change(prev=>({...prev,rules:updateItem(prev.rules,row.id,item=>({...item,enabled:e.target.value==='enabled'}))})).catch(onFailure)}><option value="enabled">Guardada</option><option value="disabled">Desativada</option></NexoSelect></label></article>)}</div>
  </section>;
}

function EventNeeds({plan,ledger,change,busy,onFailure}:{plan:FinancialPlan;ledger:LocalFinancialState;change:Editor;busy:boolean;onFailure:(reason:unknown)=>void}){
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const result = searchExpenseEvents(ledger.events, query, page);
  const expenses = result.matches;
  const phone=usePhone();
  const choose=(eventId:string,necessity:Importance|'')=>void change(prev=>({...prev,eventNecessities:[...(prev.eventNecessities??[]).filter(row=>row.eventId!==eventId),...(necessity?[{eventId,necessity}]:[])]})).catch(onFailure);
  return <section className="planning-section"><h2 className={phone?'sr-only':undefined}>Necessidade de cada despesa</h2>
    <p className="form-note">A natureza essencial/importante/opcional pode variar em lançamentos da mesma categoria. Estas etiquetas são anotações locais, não modificações no extrato e não sincronizam com outro dispositivo.</p>
    {phone?<Hero label="Despesas no histórico" value={String(result.total)} sub="Toque em Essencial, Importante ou Opcional"/>:null}
    <label>Buscar em todo o histórico por descrição ou data
      <input type="search" value={query} maxLength={200} placeholder="Ex.: farmácia ou 2026-11" onChange={e=>{setQuery(e.target.value);setPage(0);}} />
    </label>
    <p role="status">{result.total} despesa(s) encontrada(s) · página {result.page+1} de {result.pages} · {NECESSITY_PAGE_SIZE} por página</p>
    {expenses.length===0?<p>Nenhuma despesa disponível para classificar.</p>:<div className="planning-records">{expenses.map(event=>{
      const current=(plan.eventNecessities??[]).find(row=>row.eventId===event.id);
      return <article key={event.id} className="planning-record">
        <div><strong>{event.description}</strong><p>{event.competenceDate} · {money(Number(event.amountCents))}</p></div>
        {phone?<div className="nx-need" role="group" aria-label={'Necessidade de '+event.description}>{(['essential','important','optional'] as const).map(value=><button key={value} type="button" disabled={busy} aria-pressed={current?.necessity===value} onClick={()=>choose(event.id,current?.necessity===value?'':value)}>{necessityLabel[value]}</button>)}</div>:<label>Necessidade<NexoSelect disabled={busy} value={current?.necessity??''} onChange={e=>void change(prev=>({
          ...prev,eventNecessities:e.target.value===''?
            (prev.eventNecessities??[]).filter(row=>row.eventId!==event.id):
            [...(prev.eventNecessities??[]).filter(row=>row.eventId!==event.id),
              {eventId:event.id,necessity:e.target.value as Importance}]
        })).catch(onFailure)}><option value="">A definir</option><option value="essential">Essencial</option><option value="important">Importante</option><option value="optional">Opcional</option></NexoSelect></label>}
      </article>;
    })}</div>}
    {result.pages>1?<nav className="planning-pagination" aria-label="Paginação do histórico">
      <button className="button button--secondary" type="button" disabled={result.page===0} onClick={()=>setPage(result.page-1)}>Anterior</button>
      <span>Página {result.page+1} de {result.pages}</span>
      <button className="button button--secondary" type="button" disabled={result.page>=result.pages-1} onClick={()=>setPage(result.page+1)}>Próxima</button>
    </nav>:null}
  </section>;
}

function AccountPreferences({plan,accounts,change,busy,onFailure}:{plan:FinancialPlan;accounts:Account[];change:Editor;busy:boolean;onFailure:(reason:unknown)=>void}){
  const [accountId,setAccountId]=useState('');
  const current=plan.accountPreferences.find(x=>x.accountId===accountId);
  const [institution,setInstitution]=useState('');
  const [liquidity,setLiquidity]=useState<AccountPreference['liquidity']>('unknown');
  const [restriction,setRestriction]=useState('');
  useEffect(()=>{setInstitution(current?.institution??'');setLiquidity(current?.liquidity??'unknown');setRestriction(current?.usageRestriction??'');},[accountId,current?.institution,current?.liquidity,current?.usageRestriction]);
  const phone=usePhone();
  async function save(){
    if(!accounts.some(a=>a.id===accountId))throw new TypeError('Conta não encontrada.');
    await change(prev=>({
      ...prev,accountPreferences:[...prev.accountPreferences.filter(x=>x.accountId!==accountId),
        {accountId,institution:institution.trim(),liquidity,usageRestriction:restriction.trim()}]
    }));
  }
  const form=<>
    <div className="planning-grid">
      <label>Conta existente<NexoSelect variant="account" value={accountId} onChange={e=>setAccountId(e.target.value)}><option value="">Selecione</option>{accounts.map(a=><option data-nexo-kind={a.kind} key={a.id} value={a.id}>{a.name}</option>)}</NexoSelect></label>
      <label>Instituição<input value={institution} maxLength={120} onChange={e=>setInstitution(e.target.value)}/></label>
      <label>Liquidez<NexoSelect value={liquidity} onChange={e=>setLiquidity(e.target.value as AccountPreference['liquidity'])}><option value="unknown">A confirmar</option><option value="immediate">Disponível imediatamente</option><option value="restricted">Resgate/uso restrito</option></NexoSelect></label>
      <label>Restrição de uso<input value={restriction} maxLength={240} onChange={e=>setRestriction(e.target.value)} placeholder="Ex.: transporte, prazo de resgate"/></label>
    </div>
    <button type="button" className="button button--primary" disabled={busy||!accountId} onClick={()=>void save().catch(onFailure)}>Salvar anotação</button>
  </>;
  return <section className="planning-section"><h2 className={phone?'sr-only':undefined}>Preferências de conta</h2>
    {phone?<Fold title="Anotar uma conta" subtitle="Instituição, liquidez e restrição" icon={Wallet} color="var(--nexo-cat-casa)"><p className="form-note">Instituição, liquidez e restrições são anotações. Não alteram saldo, titularidade, instituição na Pluggy nem o cadastro original da conta.</p>{form}</Fold>:<><p className="form-note">Instituição, liquidez e restrições são anotações. Não alteram saldo, titularidade, instituição na Pluggy nem o cadastro original da conta.</p>{form}</>}
    <div className="planning-records">{accounts.map(a=><article key={a.id} className="planning-record"><div><strong>{a.name}</strong><p>{a.availability==='restricted'?'Uso restrito':a.availability==='reserved'?'Reservada':'Livre'} · {plan.accountPreferences.find(p=>p.accountId===a.id)?.institution||'Instituição não informada'}</p><small>{plan.accountPreferences.find(p=>p.accountId===a.id)?.usageRestriction||'Sem observações adicionais'}</small></div></article>)}</div>
  </section>;
}
