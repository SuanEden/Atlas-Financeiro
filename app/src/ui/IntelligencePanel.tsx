import {formatBRL,realBRL} from './money';
import { allocateUnlinkedPayment } from '../application/payment-allocation';
import {readConfirmedBillPayments} from '../application/connected-bills';
import {useEffect,useMemo,useState} from 'react';
import {liveQuery} from 'dexie';
import {Brain,Tag,CreditCard,RotateCcw,ClipboardList,Trash2} from 'lucide-react';
import {isEntitySelectable,type LocalFinancialState} from '../domain';
import {LiabilityStore} from '../application/liability-store';
import {keywordCandidates,keywordChanged,readKeywordRules,writeKeywordRules,upsertKeywordRule,validKeyword,type KeywordRule,invoiceDescription} from '../application/keyword-rules';
import {invoiceOptions,confirmInvoiceAllocation} from '../domain/invoice-allocation';
import {liabilityPosition,type LiabilityRecord} from '../domain/liabilities';
import {looksLikeBankRefund,confirmedBankRefunds} from '../domain/bank-refunds';
import {activeEventIds,formatFinancialDate} from './financial-view';
import {NexoSelect} from './NexoSelect';
import {DialogFrame} from './Forms';
import {parseBRL} from '../domain';
export function IntelligencePanel({state,owner,server,today,records,onApply,onReview,onRefund,onCards,onInvoice}:{state:LocalFinancialState;owner:string;server:string;today:string;records:LiabilityRecord[];onApply:(ids:string[],categoryId:string)=>Promise<void>;onReview:()=>void;onRefund:(id:string)=>void;onCards:()=>void;onInvoice:(id:string)=>void}){
 const scope=server+':'+owner;
 const [rules,setRules]=useState<KeywordRule[]>([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[ready,setReady]=useState(false);
 useEffect(()=>{const load=()=>{try{setRules(readKeywordRules(localStorage,scope));setReady(true);}catch{setRules([]);setReady(false);setError('Não foi possível ler regras locais.');}};load();window.addEventListener('storage',load);window.addEventListener(keywordChanged,load);return()=>{window.removeEventListener('storage',load);window.removeEventListener(keywordChanged,load);};},[scope]);
 const {matches,review}=keywordCandidates(state,owner,rules);
 const active=activeEventIds(state),refunds=confirmedBankRefunds(state);
 const position=liabilityPosition(records,state,today);
 const invoices=state.events.filter(e=>e.userId===owner&&active.has(e.id)&&e.kind==='expense'&&e.status==='confirmed'&&invoiceDescription(e.description));
 const [connectedIds,setConnectedIds]=useState<string[]>([]);
 useEffect(()=>{const load=()=>{try{setConnectedIds(readConfirmedBillPayments(localStorage,scope).map(r=>r.eventId));}catch{setConnectedIds([]);}};load();window.addEventListener('storage',load);window.addEventListener('atlas:card-payment-links-changed',load);return()=>{window.removeEventListener('storage',load);window.removeEventListener('atlas:card-payment-links-changed',load);};},[scope]);
 const pendingInvoices=invoices.filter(e=>(position.used.get(e.id)??0n)<e.amountCents&&!connectedIds.includes(e.id)&&!([...refunds.values()].some(x=>x.id===e.id)));
 const pendingRefunds=state.events.filter(e=>e.userId===owner&&active.has(e.id)&&looksLikeBankRefund(e)&&!refunds.has(e.id));
 const [phrase,setPhrase]=useState(''),[account,setAccount]=useState(''),[kind,setKind]=useState<'income'|'expense'>('expense'),[category,setCategory]=useState(''),[editing,setEditing]=useState('');
 const categories=state.categories.filter(c=>c.userId===owner&&(c.kind===kind||c.kind==='both')&&isEntitySelectable(state.entityLifecycles??[],owner,'category',c.id));
 const accounts=state.accounts.filter(a=>a.userId===owner&&isEntitySelectable(state.entityLifecycles??[],owner,'account',a.id));
 async function mutate(fn:(rows:KeywordRule[])=>KeywordRule[]){if(busy||!ready)return;setBusy(true);setError('');try{const work=()=>{writeKeywordRules(localStorage,scope,fn(readKeywordRules(localStorage,scope)));window.dispatchEvent(new Event(keywordChanged));};if(navigator.locks)await navigator.locks.request('nexo-keywords:'+scope,work);else work();setNotice('Padrão atualizado. Nenhuma categoria foi aplicada automaticamente.');}catch(e){setError(e instanceof Error?e.message:'Falha ao salvar padrão.');}finally{setBusy(false);}}
 async function apply(ids:string[],categoryId:string){if(busy)return;setBusy(true);setError('');try{await onApply(ids,categoryId);setNotice(ids.length+' classificação(ões) confirmada(s).');}catch(e){setError(e instanceof Error?e.message:'Não foi possível classificar.');}finally{setBusy(false);}}
 const groups=new Map<string,typeof matches>();
 for(const m of matches.filter(m=>m.categoryIds.length===1)){const id=m.categoryIds[0]!;groups.set(id,[...(groups.get(id)??[]),m]);}
 const pending = [
  {label:'Categorias sugeridas', count:matches.length, Icon:Tag},
  {label:'Pagamentos a revisar', count:pendingInvoices.length, Icon:CreditCard},
  {label:'Possíveis estornos', count:pendingRefunds.length, Icon:RotateCcw},
  {label:'Sem sugestão', count:review.length, Icon:ClipboardList},
 ].filter(item=>item.count>0);
 const pendingCount=pending.reduce((total,item)=>total+item.count,0);
 return <section className="flow-section nexo-intelligence" aria-label="Inteligência NEXO">
 <details className="nexo-intelligence-disclosure">
  <summary><Brain size={21} aria-hidden="true"/><span>Inteligência NEXO</span><small>{pendingCount ? pendingCount+' '+(pendingCount===1?'pendência':'pendências') : 'Sem pendências'}</small></summary>
  {pending.length>0?<div className="nexo-intelligence-summary">{pending.map(({label,count,Icon})=><div key={label}><Icon size={18} aria-hidden="true"/><strong>{count}</strong><span>{label}</span></div>)}</div>:null}
 {error?<p role="alert" className="form-error">{error}</p>:null}{notice?<p role="status" className="form-note">{notice}</p>:null}
 <details><summary>Gerenciar padrões por palavra-chave ({rules.length})</summary><form className="stack-form" onSubmit={e=>{e.preventDefault();if(!accounts.some(a=>a.id===account)||!categories.some(c=>c.id===category)||!validKeyword(phrase)){setError('Informe uma palavra específica, conta e categoria ativa.');return;}if(!window.confirm('Autorizar este padrão de sugestão para esta conta? Nenhuma movimentação será classificada agora.'))return;void mutate(rows=>upsertKeywordRule(rows,{id:editing||crypto.randomUUID(),phrase,accountId:account,categoryId:category,kind,...(rows.find(row=>row.id===editing)?.disabled?{disabled:true as const}:{})}));setEditing('');setPhrase('');}}>
 <label>Palavra-chave<input value={phrase} onChange={e=>setPhrase(e.target.value)} placeholder="Ex.: Uber Trip" maxLength={100}/></label><div className="form-grid"><label>Tipo<NexoSelect value={kind} onChange={e=>{setKind(e.target.value==='income'?'income':'expense');setCategory('');}}><option value="expense">Despesa</option><option value="income">Receita</option></NexoSelect></label><label>Conta<NexoSelect variant="account" value={account} onChange={e=>setAccount(e.target.value)}><option value="">Selecione</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</NexoSelect></label></div><label>Categoria<NexoSelect variant="category" value={category} onChange={e=>setCategory(e.target.value)}><option value="">Selecione</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</NexoSelect></label><button className="button button--primary" disabled={busy||!ready||!validKeyword(phrase)||!account||!category}>{editing?'Salvar alteração':'Autorizar padrão'}</button></form>
 {rules.map(r=><div className="obligation-row" key={r.id}><span><strong>{r.phrase}</strong><small>{state.accounts.find(a=>a.id===r.accountId)?.name??'Conta indisponível'} · {state.categories.find(c=>c.id===r.categoryId)?.name??'Categoria indisponível'}</small></span><div className="liability-toolbar"><button type="button" className="button button--secondary" onClick={()=>{setEditing(r.id);setPhrase(r.phrase);setKind(r.kind);setAccount(r.accountId);setCategory(r.categoryId);}}>Editar padrão</button><button type="button" className="button button--secondary" disabled={busy} onClick={()=>void mutate(rows=>rows.map(row=>{
 if(row.id!==r.id)return row;
 const {disabled,...active}=row;
 return disabled?active:{...active,disabled:true as const};
 }))}>{r.disabled?'Reativar padrão':'Desativar padrão'}</button><button type="button" className="entity-action" aria-label={'Remover padrão '+r.phrase} disabled={busy} onClick={()=>{if(window.confirm('Remover este padrão? Classificações anteriores serão preservadas.'))void mutate(rows=>rows.filter(x=>x.id!==r.id));}}><Trash2 size={16}/></button></div></div>)}
 </details>
 <details><summary>Confirmar categorias sugeridas ({matches.length})</summary>{[...groups].map(([id,items])=><article className="nexo-intelligence-group" key={id}><strong>{state.categories.find(c=>c.id===id)?.name}</strong><p className="form-note">{items.length} movimentações identificadas</p>{items.slice(0,200).map(m=><div className="obligation-row" key={m.event.id}><span><strong>{m.event.description}</strong><small>{formatFinancialDate(m.event.competenceDate)}</small></span><b>{formatBRL(m.event.amountCents)}</b><button type="button" className="button button--secondary" disabled={busy} onClick={()=>void apply([m.event.id],id)}>Confirmar</button></div>)}<button type="button" className="button button--primary" disabled={busy} onClick={()=>{if(window.confirm('Classificar '+Math.min(items.length,200)+' movimentações listadas nesta categoria?'))void apply(items.slice(0,200).map(m=>m.event.id),id);}}>Classificar {Math.min(items.length,200)} movimentações</button></article>)}
 {matches.filter(m=>m.categoryIds.length>1).map(m=><div className="nexo-intelligence-group" key={m.event.id}><strong>{m.event.description}</strong><p>Mais de uma categoria possível. Escolha:</p>{m.categoryIds.map(id=><button key={id} type="button" className="button button--secondary" disabled={busy} onClick={()=>void apply([m.event.id],id)}>{state.categories.find(c=>c.id===id)?.name}</button>)}</div>)}{!matches.length?<p className="form-note">Nenhuma sugestão por palavra-chave disponível.</p>:null}</details>
 <details><summary>Pagamentos de fatura ({pendingInvoices.length})</summary>{pendingInvoices.slice(0,50).map(e=><div className="obligation-row" key={e.id}><span><strong>{e.description}</strong><small>{formatFinancialDate(e.competenceDate)} · {state.accounts.find(a=>a.id===e.accountId)?.name}</small></span><b>{formatBRL(e.amountCents)}</b><button type="button" className="button button--secondary" onClick={()=>onInvoice(e.id)}>Vincular fatura</button></div>)}<button type="button" className="button button--secondary" onClick={onCards}>Consultar cartões conectados e manuais</button></details>
 <details><summary>Estornos para conferir ({pendingRefunds.length})</summary>{pendingRefunds.slice(0,50).map(e=><div className="obligation-row" key={e.id}><span>{e.description}</span><b>{formatBRL(e.amountCents)}</b><button type="button" className="button button--secondary" onClick={()=>onRefund(e.id)}>Vincular estorno</button></div>)}</details>
 <button type="button" className="button button--secondary" onClick={onReview}>Abrir revisão financeira</button><p className="form-note">Regras e classificações permanecem locais. A revisão existente permite exportar para o gestor; nenhum envio automático.</p></details></section>;
}
export function useInvoiceRecords(owner:string,server:string){
 const scope=server+':'+owner;
 const [data,setData]=useState<{scope:string;records:LiabilityRecord[];error:string}>({scope:'',records:[],error:''});
 useEffect(()=>{const store=new LiabilityStore(owner,server);const sub=liveQuery(()=>store.read()).subscribe({next:records=>setData({scope,records,error:''}),error:()=>setData({scope,records:[],error:'Não foi possível consultar faturas manuais.'})});return()=>{sub.unsubscribe();store.close();};},[owner,server,scope]);
 return data.scope===scope?data:{scope,records:[],error:''};
}
export function InvoiceLinkDialog({state,owner,server,today,eventId,readState,onClose,onCards,onSaved}:{state:LocalFinancialState;owner:string;server:string;today:string;eventId:string;readState:()=>Promise<LocalFinancialState>;onClose:()=>void;onCards:()=>void;onSaved:()=>void}){
 const store=useMemo(()=>new LiabilityStore(owner,server),[owner,server]);const [records,setRecords]=useState<LiabilityRecord[]>([]),[ready,setReady]=useState(false),[target,setTarget]=useState(''),[amount,setAmount]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{const sub=liveQuery(()=>store.read()).subscribe({next:r=>{setRecords(r);setReady(true);},error:()=>setError('Não foi possível ler faturas manuais.')});return()=>sub.unsubscribe();},[store]);
 const {available,options}=invoiceOptions(records,state,owner,eventId,today),due=options.find(d=>d.id===target),event=state.events.find(e=>e.id===eventId);
 const money=()=>{try{return parseBRL(amount);}catch{return 0n;}};
 const cents=money();
 return <DialogFrame title="Vincular pagamento de fatura" onClose={()=>{if(!busy)onClose();}}><form className="stack-form" onSubmit={async e=>{e.preventDefault();if(busy||!due||cents<=0n)return;setBusy(true);setError('');try{const current=await readState();await allocateUnlinkedPayment(localStorage,store,eventId,rows=>confirmInvoiceAllocation(rows,current,owner,eventId,target,cents,today,crypto.randomUUID()));onSaved();}catch(reason){setError(reason instanceof Error?reason.message:'Pagamento não vinculado.');}finally{setBusy(false);}}}><p><strong>{event?.description}</strong> · {event?formatBRL(event.amountCents):''}</p><p className="form-note">Disponível para vincular: {formatBRL(available)}. Escolha a fatura manual correta. Não crie outra despesa; não vincule aqui pagamentos já conferidos no cartão conectado.</p>
 <label>Fatura manual<NexoSelect value={target} onChange={e=>{const d=options.find(x=>x.id===e.target.value);setTarget(e.target.value);setAmount(d?realBRL(available<d.remainingCents?available:d.remainingCents).replace(/[^0-9,]/g,''):'');}}><option value="">Selecione</option>{options.map(d=><option key={d.id} value={d.id}>{d.name} · {formatFinancialDate(d.date)} · {formatBRL(d.remainingCents)}</option>)}</NexoSelect></label><label>Valor a abater (R$)<input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label>{due?<div className="forecast-grid"><div><span>Antes</span><strong>{formatBRL(due.remainingCents)}</strong></div><div><span>Após confirmar</span><strong>{cents>0n&&cents<=available&&cents<=due.remainingCents?formatBRL(due.remainingCents-cents):'Confira valor'}</strong></div></div>:null}
 {!options.length&&ready?<p className="form-note">Nenhuma fatura manual elegível. Consulte as faturas conectadas; o valor bancário não será abatido novamente sem confirmação do banco.</p>:null}
 {error?<p role="alert">{error}</p>:null}<button type="button" className="button button--secondary" disabled={busy} onClick={onCards}>Conferir cartões conectados</button><footer className="dialog-actions"><button type="button" className="button button--ghost" onClick={onClose} disabled={busy}>Cancelar</button><button className="button button--primary" disabled={!ready||busy||!due||cents<=0n||cents>available||cents>due.remainingCents}>Confirmar vínculo</button></footer></form></DialogFrame>;
}
