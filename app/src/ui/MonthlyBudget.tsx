import {NexoMonthField} from './NexoMonthField';
import { NexoSelect } from './NexoSelect';
import {useState} from 'react';
import {History,List} from 'lucide-react';
import {Row,SheetHead} from './PhoneCategories';
import {Sheet} from './PhoneLists';
import './phone-lists.css';
import './phone-planning.css';
import {categoryStyle} from './category-style';
import {Gauge} from 'lucide-react';
import {usePhone} from './use-phone';
import {LimitsOverview} from './LimitsOverview';
import {calculateBudgetUsage,formatBRL,parseBRL,assertEntryAmount,isEntitySelectable,type LocalFinancialState} from '../domain';
import {budgetConflict,type BudgetSyncView} from './use-budget-sync';
import {financialMonthPeriod} from './financial-view';

type Revision={categoryId:string;month:string;limitCents:string|null;recordedAt:string};
export function load(key:string):Revision[]{
 const raw=localStorage.getItem(key);if(raw===null)return [];
 const parsed:unknown=JSON.parse(raw);
 if(!Array.isArray(parsed)||parsed.some(r=>!r||typeof r.categoryId!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month)||typeof r.recordedAt!=='string'||!(r.limitCents===null||(typeof r.limitCents==='string'&&/^[1-9]\d{0,10}$/.test(r.limitCents)))))throw new Error('Histórico de orçamento local inválido. Nenhum dado foi substituído.');
 return parsed as Revision[];
}
export function MonthlyBudget({state,today,ownerId,serverId,budgetSync}:{state:LocalFinancialState;today:string;ownerId:string;serverId?:string;budgetSync?:BudgetSyncView}){
 const key='atlas:budget-draft:v1:'+encodeURIComponent(serverId??'local')+':'+ownerId;
 return <BudgetEditor key={key} storageKey={key} state={state} today={today} ownerId={ownerId} {...(budgetSync?{sync:budgetSync}:{})}/>;
}
function BudgetEditor({storageKey,state,today,ownerId,sync}:{storageKey:string;state:LocalFinancialState;today:string;ownerId:string;sync?:BudgetSyncView}){
 const [initial]=useState(()=>{try{return {history:load(storageKey),error:''};}catch{return {history:[] as Revision[],error:'Não foi possível ler os limites locais. O histórico existente não será sobrescrito.'};}});
 const [localHistory,setHistory]=useState(initial.history),[error,setError]=useState(initial.error);
 const cloudHistory=sync?.snapshot?.confirmed??[];
 const history=sync?cloudHistory:localHistory;
 const busy=sync?.busy??false;
 const ready=sync?.snapshot?.confirmed!=null;
 const [month,setMonth]=useState(today.slice(0,7)),[category,setCategory]=useState(''),[value,setValue]=useState('');
 const all=state.categories.filter(c=>c.kind!=='income');
 const selectable=all.filter(c=>isEntitySelectable(state.entityLifecycles??[],ownerId,'category',c.id));
 const current=new Map(history.filter(r=>r.month===month).map(r=>[r.categoryId,r.limitCents]));
 const moneyInput=(n:string)=>formatBRL(BigInt(n)).replace('R$ ','');
 const labelFor=(id:string)=>{const c=state.categories.find(x=>x.id===id);if(!c)return 'Categoria não disponível';const parts=[c.name],seen=new Set([id]);let parent=c.parentId;while(parent&&!seen.has(parent)){seen.add(parent);const p=state.categories.find(x=>x.id===parent);if(!p)break;parts.unshift(p.name);parent=p.parentId;}return parts.join(' > ');};
 function choose(id:string){setCategory(id);const prior=current.get(id);setValue(prior?moneyInput(prior):'');}
 async function save(clear=false):Promise<boolean>{
  setError('');
  try{
   if(!sync&&initial.error)throw new Error(initial.error);
   financialMonthPeriod(month+'-01');
   if(!selectable.some(c=>c.id===category))throw new Error('Selecione uma categoria de despesa ativa.');
   let cents:string|null=null;if(!clear){const n=parseBRL(value);assertEntryAmount(n);cents=n.toString();}
   if(sync){await sync.enqueue(category,month,cents);if(clear)setValue('');return true;}
   const existing=load(storageKey);
   const prior=[...existing].reverse().find(r=>r.month===month&&r.categoryId===category);
   if((prior?.limitCents??null)===cents){setHistory(existing);return true;}
   const next=[...existing,{categoryId:category,month,limitCents:cents,recordedAt:new Date().toISOString()}];
   localStorage.setItem(storageKey,JSON.stringify(next));setHistory(next);if(clear)setValue('');return true;
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível salvar o orçamento local.');return false;}
 }
 const phone=usePhone();
 const [panel,setPanel]=useState<'form'|'details'|'history'|null>(null);
 const goToForm=(id:string)=>{setError(initial.error);choose(id);setPanel('form');};
 const rows=all.map(c=>({c,usage:calculateBudgetUsage(state,month,c.id,today),raw:current.get(c.id)}));
 const activeRows=rows.filter(({usage,raw})=>!!raw||usage.spentCents!==0n||usage.pendingCents!==0n);
 const inactiveRows=rows.filter(({usage,raw})=>!raw&&usage.spentCents===0n&&usage.pendingCents===0n);
 const renderRow=({c,usage,raw}:(typeof rows)[number])=>{
   const limit=raw?BigInt(raw):undefined;
   const percentage=limit===undefined?undefined:Number(usage.spentCents*10000n/limit)/100;
   return <article className="budget-row" key={c.id}><div className="budget-row-head"><strong>{labelFor(c.id)}</strong><small>{limit===undefined?'Sem limite definido':percentage!.toLocaleString('pt-BR',{maximumFractionDigits:1})+'% utilizado'}</small></div>
    {limit!==undefined?<div className="budget-track" aria-hidden="true"><span style={{width:Math.max(0,Math.min(100,percentage!))+'%'}} data-over={usage.spentCents>limit}/></div>:null}
    <div className="budget-values"><span>Realizado <b>{formatBRL(usage.spentCents)}</b></span><span>Compromissos <b>{formatBRL(usage.pendingCents)}</b></span><span>Limite <b>{limit===undefined?'—':formatBRL(limit)}</b></span><span>Restante <b>{limit===undefined?'—':formatBRL(limit-usage.spentCents)}</b></span><span>Após compromissos <b>{limit===undefined?'—':formatBRL(limit-usage.spentCents-usage.pendingCents)}</b></span></div>
   </article>;
 };
 const limited=rows.flatMap(({c,usage,raw})=>raw?[{category:c,spentCents:usage.spentCents,pendingCents:usage.pendingCents,limitCents:BigInt(raw)}]:[]);
 const daysLeft=month===today.slice(0,7)?new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate()-Number(today.slice(8))+1:undefined;
 const details=all.length===0?<p className="compact-empty">Cadastre categorias de despesa para organizar o orçamento.</p>:<div className="budget-rows">{activeRows.map(renderRow)}{inactiveRows.length>0?<details className="budget-history"><summary>Categorias sem limite ou valores no mês · {inactiveRows.length}</summary>{inactiveRows.map(renderRow)}</details>:null}</div>;
 const cloud=<>
  {sync?<div className="budget-cloud-status"><span role="status">{busy?'Conferindo nuvem…':!ready?'Aguardando primeira consulta':!sync.online?'Cópia local · offline':sync.snapshot?.pending.length?'Alterações de orçamento pendentes':'Histórico local recebido'}</span><button className="button button--secondary" type="button" disabled={busy||!sync.online} onClick={()=>void sync.refresh()}>Atualizar orçamento</button></div>:null}
  {sync?.error?<p role="alert" className="form-error">{sync.error}</p>:null}
  {sync?.snapshot?.pending.length?<section className="budget-pending"><h3>Alterações aguardando confirmação</h3>{sync.snapshot.pending.map(p=><div className="budget-row" key={p.id}><strong>{labelFor(p.categoryId)} · {p.month}</strong><p>{p.limitCents===null?'Remover limite':formatBRL(BigInt(p.limitCents))} · {budgetConflict(sync.snapshot!,p)?'Conflito: outro dispositivo alterou este limite':'Pendente de envio ou confirmação'}</p>{budgetConflict(sync.snapshot!,p)?<button type="button" className="button button--secondary" disabled={busy||!sync.online} onClick={()=>{if(window.confirm('Aceitar o limite remoto e guardar esta tentativa no histórico?'))void sync.acceptRemote(p.id).catch(e=>setError(e instanceof Error?e.message:'Não foi possível registrar a decisão.'));}}>Aceitar remoto e preservar tentativa</button>:null}</div>)}</section>:null}
 </>;
 const dismissed=<>
  {sync?.snapshot?.dismissed.length?<details className="budget-history"><summary>Tentativas preservadas · {sync.snapshot.dismissed.length}</summary>{sync.snapshot.dismissed.map(p=><p key={p.id}>{p.month} · {labelFor(p.categoryId)} · {p.limitCents===null?'Remoção':formatBRL(BigInt(p.limitCents))}</p>)}</details>:null}
  {sync&&localHistory.length>0?<details className="budget-history"><summary>Histórico local anterior · {localHistory.length} alterações</summary><p>Os registros anteriores permanecem preservados. Para levar um limite à nuvem, selecione o mês e categoria e use o valor como referência; salve explicitamente.</p>{localHistory.slice().reverse().map((r,i)=><p key={i}>{r.month} · {labelFor(r.categoryId)} · {r.limitCents===null?'Removido':formatBRL(BigInt(r.limitCents))}</p>)}</details>:null}
 </>;
 const note=
  <p className="form-note">{sync?'Limites confirmados ficam disponíveis offline após a primeira consulta. Alterações locais aguardam confirmação da nuvem; conflitos exigem revisão.':'Limites são salvos apenas neste navegador, separados dos lançamentos.'} Categorias superiores incluem suas subcategorias: não some esses limites como se fossem independentes.</p>;
 const editor=
  <form className="budget-editor" onSubmit={e=>{e.preventDefault();void save().then(ok=>{if(ok)setPanel(null);});}}>
   <label>Categoria<NexoSelect variant="category" aria-label="Categoria do orçamento" value={category} onChange={e=>choose(e.target.value)}><option value="">Selecione</option>{selectable.map(c=><option data-nexo-kind={c.kind} value={c.id} key={c.id}>{labelFor(c.id)}</option>)}</NexoSelect></label>
   <label>Limite mensal (R$)<input aria-label="Limite mensal" inputMode="decimal" placeholder="0,00" value={value} onChange={e=>setValue(e.target.value)}/></label>
   <button className="button button--primary" disabled={!category||(!sync&&!!initial.error)||!!sync&&(!ready||busy||!!sync.snapshot?.pending.some(p=>p.categoryId===category&&p.month===month))}>Salvar limite</button>
   <button className="button button--secondary" type="button" disabled={!category||!current.get(category)||(!sync&&!!initial.error)||!!sync&&(!ready||busy||!!sync.snapshot?.pending.some(p=>p.categoryId===category&&p.month===month))} onClick={()=>void save(true).then(ok=>{if(ok)setPanel(null);})}>Remover limite</button>
  </form>;
 const historyLines=history.filter(r=>r.month===month).slice().reverse().map((r,i)=><p key={i}>{labelFor(r.categoryId)} · {r.limitCents===null?'Limite removido':formatBRL(BigInt(r.limitCents))} · {new Date(r.recordedAt).toLocaleString('pt-BR')}</p>);
 const monthCount=history.filter(r=>r.month===month).length;
 const close=()=>setPanel(null);
 const picked=state.categories.find(c=>c.id===category),look=picked?categoryStyle(picked,state.categories):undefined;
 if(phone)return <section className="monthly-budget nx-phone nx-planning" aria-labelledby="budget-title">
  <h2 id="budget-title" className="sr-only">Orçamento mensal</h2>
  <div className="period-filter"><NexoMonthField label="Mês do orçamento" value={month} onChange={next=>{setMonth(next||today.slice(0,7));setCategory('');setValue('');}}/></div>
  {!sync||ready?<LimitsOverview rows={limited} categories={state.categories} daysLeft={daysLeft} onPick={goToForm} onNew={()=>goToForm('')}/>:null}
  {cloud}
  {panel!=='form'&&error?<p className="form-error" role="alert">{error}</p>:null}
  <Row icon={List} color="var(--nexo-cat-transporte)" title="Detalhes por categoria" subtitle="Realizado, compromissos e restante" onClick={()=>setPanel('details')}/>
  <Row icon={History} color="var(--muted)" title="Histórico de limites" subtitle={monthCount===1?'1 alteração no mês':monthCount+' alterações no mês'} onClick={()=>setPanel('history')}/>
  {panel==='form'?<Sheet title={picked?'Limite':'Novo limite'} onClose={close}><article className="history-row nx-detail">
   <SheetHead icon={look?.Icon??Gauge} color={look?.color??'var(--accent)'} name={picked?labelFor(picked.id):'Novo limite'} info="Limite mensal"/>
   <div className="nx-plan-sheet">{editor}{error?<p className="form-error" role="alert">{error}</p>:null}{note}</div>
  </article></Sheet>:null}
  {panel==='details'?<Sheet title="Detalhes por categoria" onClose={close}><article className="history-row nx-detail">
   <SheetHead icon={List} color="var(--nexo-cat-transporte)" name="Detalhes por categoria" info="No mês escolhido"/>
   <div className="nx-plan-sheet">{details}</div>
  </article></Sheet>:null}
  {panel==='history'?<Sheet title="Histórico de limites" onClose={close}><article className="history-row nx-detail">
   <SheetHead icon={History} color="var(--muted)" name="Histórico de limites" info="Exportação e recuperação na Central de dados"/>
   <div className="nx-plan-sheet">{monthCount?historyLines:<p className="nx-detail-note">Nenhuma alteração neste mês.</p>}{dismissed}</div>
  </article></Sheet>:null}
 </section>;
 return <section className="flow-section monthly-budget" aria-labelledby="budget-title">
  <div className="section-heading"><div><p className="section-kicker">Planejamento · {sync?'nuvem':'local'}</p><h2 id="budget-title">Orçamento mensal</h2></div><div className="period-filter"><NexoMonthField label="Mês do orçamento" value={month} onChange={next=>{setMonth(next||today.slice(0,7));setCategory('');setValue('');}}/></div></div>
  {note}
  {cloud}
  {dismissed}
  {editor}
  {error?<p className="form-error" role="alert">{error}</p>:null}
  {details}
  <details className="budget-history"><summary>Histórico de limites · {history.filter(r=>r.month===month).length} alterações</summary>{historyLines}</details>
  <p className="form-note">Exportação e recuperação disponíveis na Central de dados.</p>
 </section>;
}

export function LocalBudgetExport({ownerId,serverId,legacy}:{ownerId:string;serverId?:string;legacy:boolean}){
 const [error,setError]=useState('');
 function exportLimits(){
  setError('');
  try{const key='atlas:budget-draft:v1:'+encodeURIComponent(serverId??'local')+':'+ownerId;const data=load(key);const url=URL.createObjectURL(new Blob([JSON.stringify({format:'atlas-budget-v2',localHistory:data},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='atlas-orcamentos-locais.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{setError('Não foi possível exportar os limites locais.');}
 }
 return <details className="budget-backup"><summary>{legacy?'Histórico local anterior de orçamento':'Orçamentos locais'}</summary><p className="form-note">Exporta o histórico local em JSON. Não substitui a cópia de orçamento sincronizada.</p><button type="button" className="button button--secondary" onClick={exportLimits}>Exportar histórico local</button>{error?<p role="alert" className="form-error">{error}</p>:null}</details>;
}
