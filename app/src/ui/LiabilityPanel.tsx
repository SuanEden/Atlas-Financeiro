import {useEffect,useMemo,useState} from 'react';
import {liveQuery} from 'dexie';
import {formatBRL,parseBRL,addMonths,type LocalFinancialState} from '../domain';
import {firstCardDue,liabilityPosition,appendAllocation,paymentCapacity,type Card,type LiabilityRecord} from '../domain/liabilities';
import {LiabilityStore} from '../application/liability-store';
import {formatFinancialDate} from './financial-view';

export function LiabilityPanel({state,today,month,ownerId,serverId}:{state:LocalFinancialState;today:string;month:string;ownerId:string;serverId?:string}){
 const store=useMemo(()=>new LiabilityStore(ownerId,serverId??'local'),[ownerId,serverId]);
 const [records,setRecords]=useState<LiabilityRecord[]>([]),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [kind,setKind]=useState<'debt'|'card'|'purchase'>('debt');
 const [name,setName]=useState(''),[original,setOriginal]=useState(''),[amount,setAmount]=useState(''),[charges,setCharges]=useState('0'),[firstDue,setFirstDue]=useState(today),[purchaseDate,setPurchaseDate]=useState(today),[installments,setInstallments]=useState('1'),[closing,setClosing]=useState('25'),[due,setDue]=useState('5'),[cardId,setCardId]=useState('');
 const [target,setTarget]=useState(''),[eventId,setEventId]=useState(''),[allocation,setAllocation]=useState('');
 useEffect(()=>{setReady(false);const sub=liveQuery(()=>store.read()).subscribe({next:rows=>{setRecords(rows);setReady(true);},error:()=>setError('Falha ao ler as obrigações locais. Nenhum dado foi substituído.')});return()=>sub.unsubscribe();},[store]);
 const cards=records.filter((r):r is Card=>r.kind==='card');
 const position=liabilityPosition(records,state,today);
 const horizon=position.dues.filter(d=>d.date.slice(0,7)>=month&&d.date.slice(0,7)<=addMonths(month,5));
 const horizonTotal=horizon.reduce((s,d)=>s+d.remainingCents,0n);
 const remaining=(id:string)=>position.dues.filter(d=>d.groupId===id).reduce((s,d)=>s+d.remainingCents,0n);
 function selectCard(id:string,date=purchaseDate){setCardId(id);const card=cards.find(c=>c.id===id);if(card&&date)try{setFirstDue(firstCardDue(card,date));}catch{/* Date field will validate on submit. */}}
 async function run(fn:()=>Promise<unknown>){if(busy||!ready)return;setBusy(true);setError('');setNotice('');try{await fn();setNotice('Registro salvo neste dispositivo. Nenhum lançamento de caixa foi criado.');}catch(e){setError(e instanceof Error?e.message:'Não foi possível salvar.');}finally{setBusy(false);}}
 async function save(){await run(async()=>{
  const id=crypto.randomUUID(),label=name.trim();let row:LiabilityRecord;
  if(kind==='debt')row={id,kind,name:label,originalCents:parseBRL(original).toString(),balanceCents:parseBRL(amount).toString(),chargesCents:parseBRL(charges).toString(),firstDue,installments:Number(installments)};
  else if(kind==='card')row={id,kind,name:label,limitCents:parseBRL(amount).toString(),closingDay:Number(closing),dueDay:Number(due)};
  else row={id,kind,cardId,name:label,amountCents:parseBRL(amount).toString(),date:purchaseDate,firstDue,installments:Number(installments)};
  await store.update(old=>[...old,row]);setName('');setAmount('');setOriginal('');
 });}
 async function link(){await run(async()=>{const cents=parseBRL(allocation).toString();await store.update(old=>appendAllocation(old,state,today,{id:crypto.randomUUID(),kind:'allocation',target,eventId,amountCents:cents}));setTarget('');setEventId('');setAllocation('');});}
 async function download(){try{const json=await store.exportBackup();const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='atlas-dividas-cartoes.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError(e instanceof Error?e.message:'Falha na exportação.');}}
 async function restore(file:File|undefined){if(!file)return;if(!window.confirm('Recuperar a cópia neste dispositivo, somente se o destino estiver vazio ou idêntico?'))return;await run(async()=>{if(file.size>5*1024*1024)throw new Error('Arquivo excede 5 MiB.');await store.restoreBackup(await file.text());});}
 return <section className="flow-section liabilities-panel" aria-labelledby="liability-title">
 <div className="section-heading"><div><p className="section-kicker">Controle de compromissos · prévia local</p><h2 id="liability-title">Dívidas, cartões e faturas</h2></div></div>
 <p className="form-note">Cadastro manual neste aparelho, sem sincronização por enquanto. Não importe dívidas antigas automaticamente. As parcelas e faturas abaixo são uma previsão separada: não são somadas ao caixa, orçamento ou saldo seguro, pois podem já estar registradas em Movimentações. Confirme vencimentos e vincule pagamentos existentes.</p>
 <div className="forecast-grid"><div><span>Saldo em aberto cadastrado</span><strong>{formatBRL(position.totalCents)}</strong></div><div><span>Vencidos</span><strong>{formatBRL(position.overdueCents)}</strong></div><div><span>Em aberto nos 6 meses selecionados</span><strong>{formatBRL(horizonTotal)}</strong></div></div>
 {position.invalid.length>0?<p role="alert" className="warning-copy">{position.invalid.length} vínculo(s) precisam de revisão: a movimentação pode ter sido estornada, substituída ou deixado de cobrir o valor. Não foram abatidos do saldo.</p>:null}
 <details className="liability-action"><summary>Novo cadastro</summary>
 <form className="liability-form" onSubmit={e=>{e.preventDefault();void save();}}>
 <label>Tipo<select aria-label="Tipo de compromisso" value={kind} onChange={e=>{const value=e.target.value as typeof kind;setKind(value);setName('');setAmount('');if(value==='purchase'&&cards[0])selectCard(cards[0].id);}}><option value="debt">Dívida ou acordo</option><option value="card">Cartão de crédito</option><option value="purchase">Compra no cartão</option></select></label>
 <label>{kind==='debt'?'Credor / dívida':kind==='card'?'Nome do cartão':'Descrição da compra'}<input required maxLength={120} aria-label="Nome do compromisso" value={name} onChange={e=>setName(e.target.value)}/></label>
 {kind==='purchase'?<><label>Cartão<select required aria-label="Cartão da compra" value={cardId} onChange={e=>selectCard(e.target.value)}><option value="">Selecione</option>{cards.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Data da compra<input required type="date" value={purchaseDate} onChange={e=>{setPurchaseDate(e.target.value);selectCard(cardId,e.target.value);}}/></label></>:null}
 {kind==='debt'?<label>Valor original (R$)<input required inputMode="decimal" value={original} onChange={e=>setOriginal(e.target.value)}/></label>:null}
 <label>{kind==='debt'?'Saldo devedor atual sem novos encargos (R$)':kind==='card'?'Limite do cartão (R$)':'Valor total da compra (R$)'}<input required inputMode="decimal" aria-label="Valor do compromisso" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
 {kind==='debt'?<label>Encargos futuros conhecidos (R$)<input required inputMode="decimal" value={charges} onChange={e=>setCharges(e.target.value)}/></label>:null}
 {kind==='card'?<><label>Dia de fechamento<input type="number" required min="1" max="31" value={closing} onChange={e=>setClosing(e.target.value)}/></label><label>Dia de vencimento<input type="number" required min="1" max="31" value={due} onChange={e=>setDue(e.target.value)}/></label></>:<><label>Primeiro vencimento<input required type="date" aria-label="Primeiro vencimento" value={firstDue} onChange={e=>setFirstDue(e.target.value)}/></label><label>Parcelas<input required type="number" aria-label="Número de parcelas" min="1" max="120" value={installments} onChange={e=>setInstallments(e.target.value)}/></label></>}
 <button className="button button--primary" disabled={!ready||busy||(kind==='purchase'&&!cards.length)}>{busy?'Salvando…':'Cadastrar compromisso'}</button>
 </form></details>
 <details className="liability-action"><summary>Carteira de dívidas e cartões · {records.filter(r=>r.kind==='debt'||r.kind==='card').length}</summary>
 {records.filter(r=>r.kind==='debt'||r.kind==='card').map(r=><article className="budget-row" key={r.id}><strong>{r.name}</strong><div className="budget-values">{r.kind==='debt'?<><span>Original <b>{formatBRL(BigInt(r.originalCents))}</b></span><span>Saldo informado <b>{formatBRL(BigInt(r.balanceCents))}</b></span><span>Encargos previstos <b>{formatBRL(BigInt(r.chargesCents))}</b></span></>:<><span>Limite cadastrado <b>{formatBRL(BigInt(r.limitCents))}</b></span><span>Fechamento / vencimento <b>{r.closingDay} / {r.dueDay}</b></span><span>Limite estimado restante <b>{formatBRL(BigInt(r.limitCents)-remaining(r.id))}</b></span></>}<span>Em aberto <b>{formatBRL(remaining(r.id))}</b></span></div></article>)}
 {records.filter(r=>r.kind==='purchase').map(r=><p className="form-note" key={r.id}>{r.name} · {formatFinancialDate(r.date)} · {formatBRL(BigInt(r.amountCents))} · {r.installments} parcela(s)</p>)}
 </details>
 <details className="liability-action" open={records.some(r=>r.kind==='debt'||r.kind==='purchase')||undefined}><summary>Parcelas e faturas por vencimento</summary>
 {position.dues.length===0?<p className="form-note">Nenhum compromisso cadastrado.</p>:position.dues.map(d=><div key={d.id} className="obligation-row liability-due"><span><strong>{d.name} · {d.kind==='card'?'Fatura':'Parcela'}</strong><small>{formatFinancialDate(d.date)} · {d.remainingCents===0n?'Quitado':d.date<today?'Vencido':d.paidCents>0n?'Parcial':'Em aberto'} · Total {formatBRL(d.amountCents)}</small></span><b>{formatBRL(d.remainingCents)}</b></div>)}
 </details>
 <details className="liability-action"><summary>Vincular pagamento existente</summary><p className="form-note">Escolha uma despesa realizada no extrato. O vínculo não cria outra despesa; pagamentos parciais são permitidos.</p>
 <form className="liability-form" onSubmit={e=>{e.preventDefault();void link();}}>
 <label>Parcela ou fatura<select required aria-label="Obrigação para pagamento" value={target} onChange={e=>setTarget(e.target.value)}><option value="">Selecione</option>{position.dues.filter(d=>d.remainingCents>0n).map(d=><option key={d.id} value={d.id}>{d.name} · {formatFinancialDate(d.date)} · {formatBRL(d.remainingCents)}</option>)}</select></label>
 <label>Movimentação realizada<select required aria-label="Pagamento realizado" value={eventId} onChange={e=>setEventId(e.target.value)}><option value="">Selecione</option>{state.events.filter(e=>paymentCapacity(state,e.id,today)>(position.used.get(e.id)??0n)).map(e=><option key={e.id} value={e.id}>{e.description} · {formatFinancialDate(e.competenceDate)} · {formatBRL(paymentCapacity(state,e.id,today)-(position.used.get(e.id)??0n))}</option>)}</select></label>
 <label>Valor a vincular (R$)<input required inputMode="decimal" aria-label="Valor vinculado" value={allocation} onChange={e=>setAllocation(e.target.value)}/></label><button className="button button--primary" disabled={!ready||busy||!target||!eventId}>Vincular pagamento</button></form></details>
 <details className="liability-action"><summary>Histórico e backup local</summary><p className="form-note">{records.length} registros preservados. O arquivo não tem criptografia e é separado dos backups de orçamento e caixa.</p>
 <button type="button" className="button button--secondary" disabled={!ready||busy} onClick={()=>void download()}>Baixar backup de compromissos</button><label className="recovery-file">Recuperar arquivo<input type="file" accept=".json,application/json" disabled={!ready||busy} onChange={e=>void restore(e.target.files?.[0])}/></label></details>
 {error?<p role="alert" className="form-error">{error}</p>:null}{notice?<p role="status">{notice}</p>:null}
 </section>;
}
