import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {CreditCard,Plus,ShoppingBag,Settings} from 'lucide-react';
import {cardThemeStyle} from './card-themes';
import {ManualCardSettings} from './ManualCardSettings';
import {useCardSettings} from './use-card-settings';
import {currentCard} from './card-settings';
import {CardPalette} from './CardPalette';
import {useCardAppearance} from './use-card-appearance';
import {liveQuery} from 'dexie';
import {formatBRL,parseBRL,addMonths,type LocalFinancialState} from '../domain';
import {firstCardDue,liabilityPosition,appendAllocation,appendRenegotiation,appendAdvance,paymentCapacity,type Card,type Debt,type Renegotiation,type LiabilityRecord} from '../domain/liabilities';
import {LiabilityStore} from '../application/liability-store';
import {formatFinancialDate} from './financial-view';
import {DialogFrame} from './Forms';

export function LiabilityPanel({state,today,month,ownerId,serverId,mode,syncAvailable=false,connectedCardsPanel}:{state:LocalFinancialState;today:string;month:string;ownerId:string;serverId?:string;mode:'debt'|'cards';syncAvailable?:boolean;connectedCardsPanel?:ReactNode}){
 const store=useMemo(()=>new LiabilityStore(ownerId,serverId??'local'),[ownerId,serverId]);
 const [records,setRecords]=useState<LiabilityRecord[]>([]),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [kind,setKind]=useState<'debt'|'card'|'purchase'>(mode==='debt'?'debt':'card');
 const [dialog,setDialog]=useState<'create'|'link'|'renegotiate'|'advance'|null>(null);
 const [name,setName]=useState(''),[original,setOriginal]=useState(''),[amount,setAmount]=useState(''),[charges,setCharges]=useState('0'),[firstDue,setFirstDue]=useState(today),[purchaseDate,setPurchaseDate]=useState(today),[installments,setInstallments]=useState('1'),[closing,setClosing]=useState('25'),[due,setDue]=useState('5'),[cardId,setCardId]=useState('');
 const {themes,choose,error:appearanceError}=useCardAppearance((serverId??'local')+':'+ownerId,'manual');
 const [managedCard,setManagedCard]=useState<string|null>(null);
 const [groupId,setGroupId]=useState(''),[reason,setReason]=useState('');
 const [target,setTarget]=useState(''),[eventId,setEventId]=useState(''),[allocation,setAllocation]=useState('');
 useEffect(()=>{setReady(false);const sub=liveQuery(()=>store.read()).subscribe({next:rows=>{setRecords(rows);setReady(true);},error:()=>setError('Falha ao ler as obrigações locais. Nenhum dado foi substituído.')});return()=>sub.unsubscribe();},[store]);
 const {settings,save:saveSettings}=useCardSettings((serverId??'local')+':'+ownerId);
 const allCards=records.filter((r):r is Card=>r.kind==='card').map(r=>currentCard(r,settings));
 const cards=allCards.filter(r=>!settings[r.id]?.archived);
 const selectedCard=allCards.find(c=>c.id===managedCard);
 const position=liabilityPosition(records,state,today);
 const visibleDues=position.dues.filter(d=>d.kind===(mode==='debt'?'debt':'card'));
 const visibleRecords: (Debt|Card)[]=mode==='cards'?allCards:records.filter((r):r is Debt=>r.kind==='debt');
 const total=visibleDues.reduce((s,d)=>s+d.remainingCents,0n),overdue=visibleDues.filter(d=>d.date<today).reduce((s,d)=>s+d.remainingCents,0n);
 const selectedGroup=visibleRecords.find(r=>r.id===groupId);
 const selectedOutstanding=visibleDues.filter(d=>d.groupId===groupId).reduce((sum,d)=>sum+d.remainingCents,0n);
 const advanceable=visibleDues.filter(d=>d.groupId===groupId&&d.date>today&&d.remainingCents>0n).reduce((sum,d)=>sum+d.remainingCents,0n);
 const horizon=visibleDues.filter(d=>d.date.slice(0,7)>=month&&d.date.slice(0,7)<=addMonths(month,5));
 const horizonTotal=horizon.reduce((s,d)=>s+d.remainingCents,0n);
 const remaining=(id:string)=>position.dues.filter(d=>d.groupId===id).reduce((s,d)=>s+d.remainingCents,0n);
 function selectCard(id:string,date=purchaseDate){setCardId(id);const card=cards.find(c=>c.id===id);if(card&&date)try{setFirstDue(firstCardDue(card,date));}catch{/* Date field will validate on submit. */}}
 async function run(fn:()=>Promise<unknown>){if(busy||!ready)return;setBusy(true);setError('');setNotice('');try{await fn();setDialog(null);setNotice('Registro salvo neste dispositivo. Nenhum lançamento de caixa foi criado.');}catch(e){setError(e instanceof Error?e.message:'Não foi possível salvar.');}finally{setBusy(false);}}
 async function save(){await run(async()=>{
  const id=crypto.randomUUID(),label=name.trim();let row:LiabilityRecord;
  if(kind==='debt')row={id,kind,name:label,originalCents:parseBRL(original).toString(),balanceCents:parseBRL(amount).toString(),chargesCents:parseBRL(charges).toString(),firstDue,installments:Number(installments)};
  else if(kind==='card')row={id,kind,name:label,limitCents:parseBRL(amount).toString(),closingDay:Number(closing),dueDay:Number(due)};
  else {const card=cards.find(c=>c.id===cardId);if(!card)throw Error('Cartão arquivado ou inexistente.');const originalCard=records.find((r):r is Card=>r.kind==='card'&&r.id===cardId);if(!originalCard)throw Error('Cartão original não encontrado.');row={id,kind,cardId,name:label,amountCents:parseBRL(amount).toString(),date:purchaseDate,firstDue,installments:Number(installments),...(card.dueDay!==originalCard.dueDay?{dueDay:card.dueDay}:{})};}
  await store.update(old=>[...old,row]);setName('');setAmount('');setOriginal('');
 });}
 async function link(){await run(async()=>{const cents=parseBRL(allocation).toString();await store.update(old=>appendAllocation(old,state,today,{id:crypto.randomUUID(),kind:'allocation',target,eventId,amountCents:cents}));setTarget('');setEventId('');setAllocation('');});}
 async function renegotiate(){if(!window.confirm('Confirma que este novo acordo foi aceito pelo credor? O histórico anterior será preservado.'))return;await run(async()=>{
  
  const previous=[...records].reverse().find((r):r is Renegotiation=>r.kind==='renegotiation'&&r.debtId===groupId);
  await store.update(old=>appendRenegotiation(old,state,today,{id:crypto.randomUUID(),kind:'renegotiation',debtId:groupId,previousId:previous?.id??null,previousCents:selectedOutstanding.toString(),totalCents:parseBRL(amount).toString(),firstDue,installments:Number(installments),date:today,reason:reason.trim()}));
 });}
 async function advance(){await run(async()=>{await store.update(old=>appendAdvance(old,state,today,{groupId,eventId,amountCents:parseBRL(allocation).toString()}));});}
 return <section className="flow-section liabilities-panel" aria-labelledby="liability-title">
 <div className="section-heading"><div><p className="section-kicker">Controle de compromissos</p><h2 id="liability-title">{mode==='debt'?'Gerenciamento de dívidas':'Cartões e faturas'}</h2></div><div className="liability-toolbar"><button className="button button--primary" type="button" disabled={!ready||busy} onClick={()=>{setKind(mode==='debt'?'debt':'card');setError('');setName('');setAmount('');setOriginal('');setDialog('create');}}>{mode==='debt'?'Nova dívida':'Novo cartão'}</button>{mode==='cards'&&cards.length>0?<button className="button button--secondary" type="button" disabled={!ready||busy} onClick={()=>{setKind('purchase');setName('');setAmount('');setError('');selectCard(cards[0]!.id);setDialog('create');}}>Nova compra</button>:null}</div></div>
 <p className="form-note">{syncAvailable?'Registros locais com sincronização na nuvem quando autorizada.':'Registros locais neste dispositivo.'} Estes compromissos não são somados à projeção de caixa para evitar duplicidades. Vincule pagamentos já registrados.</p>
 
 <div className={mode==='cards'?'atlas-card-center':undefined}>{mode==='cards'?<h3>Meus cartões</h3>:null}{mode==='cards'?connectedCardsPanel:null} <section className={mode==='cards'?'liability-action atlas-manual-cards':'liability-action'}><h3>{mode==='debt'?'Suas dívidas':'Cartões cadastrados manualmente'} · {visibleRecords.length}</h3>
 {visibleRecords.length===0?<p className="compact-empty">{mode==='debt'?'Nenhuma dívida cadastrada.':'Nenhum cartão manual cadastrado.'}</p>:null}
 {visibleRecords.map(r=><article className={r.kind==='card'?'budget-row atlas-card-tile atlas-card-manual':'budget-row'} style={r.kind==='card'?cardThemeStyle(r.name,themes[r.id]):undefined} key={r.id}><strong>{r.kind==='card'?<CreditCard size={20}/>:null}{r.name}{r.kind==='card'&&settings[r.id]?.archived?' · Arquivado':''}</strong><div className="budget-values">{r.kind==='debt'?<><span>Original <b>{formatBRL(BigInt(r.originalCents))}</b></span><span>Saldo informado <b>{formatBRL(BigInt(r.balanceCents))}</b></span><span>Encargos previstos <b>{formatBRL(BigInt(r.chargesCents))}</b></span></>:<><span>Limite cadastrado <b>{formatBRL(BigInt(r.limitCents))}</b></span><span>Fechamento / vencimento <b>{r.closingDay} / {r.dueDay}</b></span><span>Limite estimado restante <b>{formatBRL(BigInt(r.limitCents)-remaining(r.id))}</b></span></>}<span>Em aberto <b>{formatBRL(remaining(r.id))}</b></span></div><div className="liability-toolbar">{r.kind==='card'?<button type="button" className="button button--secondary" onClick={()=>setManagedCard(r.id)}><Settings size={16}/>Gerenciar</button>:null}{r.kind==='card'&&!settings[r.id]?.archived?<button type="button" className="button button--secondary" disabled={!ready||busy} onClick={()=>{setKind('purchase');setName('');setAmount('');setError('');selectCard(r.id);setDialog('create');}}><ShoppingBag size={16}/>Nova compra neste cartão</button>:null}{r.kind==='debt'&&remaining(r.id)>0n?<button type="button" className="button button--secondary" disabled={!ready||busy||position.invalid.length>0} onClick={()=>{setGroupId(r.id);setAmount('');setReason('');setFirstDue(today);setInstallments('1');setError('');setDialog('renegotiate');}}>Renegociar</button>:null}{visibleDues.some(d=>d.groupId===r.id&&d.date>today&&d.remainingCents>0n)?<button type="button" className="button button--secondary" disabled={!ready||busy||position.invalid.length>0} onClick={()=>{setGroupId(r.id);setEventId('');setAllocation('');setError('');setDialog('advance');}}>Antecipar parcelas</button>:null}</div></article>)}
 {mode==='cards'?<button type="button" className="atlas-add-card" disabled={!ready||busy} onClick={()=>{setKind('card');setName('');setAmount('');setError('');setDialog('create');}}><Plus size={22}/>Adicionar cartão manualmente</button>:null}
 {mode==='cards'?records.filter(r=>r.kind==='purchase').map(r=><p className="form-note" key={r.id}>{r.name} · {formatFinancialDate(r.date)} · {formatBRL(BigInt(r.amountCents))} · {r.installments} parcela(s)</p>):null}
 </section>
</div>
 <div className="forecast-grid" style={mode==='cards'?{marginTop:16}:undefined}><div><span>Saldo em aberto cadastrado</span><strong>{formatBRL(total)}</strong></div><div><span>Vencidos</span><strong>{formatBRL(overdue)}</strong></div><div><span>Em aberto nos 6 meses selecionados</span><strong>{formatBRL(horizonTotal)}</strong></div></div>
 {position.invalid.length>0?<p role="alert" className="warning-copy">{position.invalid.length} vínculo(s) ou acordo(s) precisam de revisão. Registros incompatíveis não reduzem o saldo.</p>:null}
 {selectedCard?<DialogFrame wide title={'Gerenciar '+selectedCard.name} onClose={()=>setManagedCard(null)}><div className="atlas-card-settings"><div className="atlas-card-settings-preview" style={cardThemeStyle(selectedCard.name,themes[selectedCard.id])}><CreditCard size={26}/><strong>{selectedCard.name}</strong><small>Cartão manual</small><span>Limite disponível estimado</span><b>{formatBRL(BigInt(selectedCard.limitCents)-remaining(selectedCard.id))}</b></div><div className="budget-values"><span>Limite <b>{formatBRL(BigInt(selectedCard.limitCents))}</b></span><span>Fechamento / vencimento <b>{selectedCard.closingDay} / {selectedCard.dueDay}</b></span></div><ManualCardSettings key={selectedCard.id} card={selectedCard} archived={!!settings[selectedCard.id]?.archived} onSave={value=>saveSettings(selectedCard.id,value)}/><h3>Identidade visual</h3><CardPalette value={themes[selectedCard.id]??''} onChange={value=>choose(selectedCard.id,value)}/>{appearanceError?<p role="alert">{appearanceError}</p>:null}<p className="form-note">Preferência salva neste navegador. Configurações locais não modificam o histórico.</p><footer className="dialog-actions"><button type="button" className="button button--primary" onClick={()=>setManagedCard(null)}>Concluir</button></footer></div></DialogFrame>:null}
 {dialog==='create'?<DialogFrame wide title={kind==='debt'?'Nova dívida':kind==='card'?'Novo cartão':'Nova compra'} onClose={()=>{if(!busy){setDialog(null);setError('');}}}>
 <form className="liability-form" onSubmit={e=>{e.preventDefault();void save();}}>

 <label>{kind==='debt'?'Credor / dívida':kind==='card'?'Nome do cartão':'Descrição da compra'}<input required maxLength={120} aria-label="Nome do compromisso" value={name} onChange={e=>setName(e.target.value)}/></label>
 {kind==='purchase'?<><label>Cartão<select required aria-label="Cartão da compra" value={cardId} onChange={e=>selectCard(e.target.value)}><option value="">Selecione</option>{cards.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Data da compra<input required type="date" value={purchaseDate} onChange={e=>{setPurchaseDate(e.target.value);selectCard(cardId,e.target.value);}}/></label></>:null}
 {kind==='debt'?<label>Valor original (R$)<input required inputMode="decimal" value={original} onChange={e=>setOriginal(e.target.value)}/></label>:null}
 <label>{kind==='debt'?'Saldo devedor atual sem novos encargos (R$)':kind==='card'?'Limite do cartão (R$)':'Valor total da compra (R$)'}<input required inputMode="decimal" aria-label="Valor do compromisso" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
 {kind==='debt'?<label>Encargos futuros conhecidos (R$)<input required inputMode="decimal" value={charges} onChange={e=>setCharges(e.target.value)}/></label>:null}
 {kind==='card'?<><label>Dia de fechamento<input type="number" required min="1" max="31" value={closing} onChange={e=>setClosing(e.target.value)}/></label><label>Dia de vencimento<input type="number" required min="1" max="31" value={due} onChange={e=>setDue(e.target.value)}/></label></>:<><label>Primeiro vencimento<input required type="date" aria-label="Primeiro vencimento" value={firstDue} onChange={e=>setFirstDue(e.target.value)}/></label><label>Parcelas<input required type="number" aria-label="Número de parcelas" min="1" max="120" value={installments} onChange={e=>setInstallments(e.target.value)}/></label></>}
 {error?<p className="form-error" role="alert">{error}</p>:null}<footer className="dialog-actions"><button className="button button--ghost" type="button" disabled={busy} onClick={()=>{setDialog(null);setError('');}}>Cancelar</button><button className="button button--primary" disabled={!ready||busy||(kind==='purchase'&&!cards.length)}>{busy?'Salvando…':'Cadastrar compromisso'}</button></footer>
 </form></DialogFrame>:null}
 <section className="liability-action"><div className="liability-toolbar"><h3>{mode==='debt'?'Parcelas por vencimento':'Faturas por vencimento'}</h3><button className="button button--secondary" type="button" disabled={!ready||busy||!visibleDues.some(d=>d.remainingCents>0n)} onClick={()=>{setTarget('');setEventId('');setAllocation('');setError('');setDialog('link');}}>Vincular pagamento</button></div>
 {visibleDues.length===0?<p className="form-note">Nenhum compromisso cadastrado.</p>:visibleDues.map(d=><div key={d.id} className="obligation-row liability-due"><span><strong>{d.name} · {d.kind==='card'?'Fatura':'Parcela'}</strong><small>{formatFinancialDate(d.date)} · {d.superseded?'Substituído por acordo':d.remainingCents===0n?'Quitado':d.date<today?'Vencido':d.paidCents>0n?'Parcial':'Em aberto'} · Total {formatBRL(d.amountCents)}</small></span><b>{formatBRL(d.remainingCents)}</b></div>)}
 </section>
 {dialog==='link'?<DialogFrame wide title="Vincular pagamento existente" onClose={()=>{if(!busy){setDialog(null);setError('');}}}><p className="form-note">Escolha uma despesa realizada no extrato. O vínculo não cria outra despesa; pagamentos parciais são permitidos.</p>
 <form className="liability-form" onSubmit={e=>{e.preventDefault();void link();}}>
 <label>Parcela ou fatura<select required aria-label="Obrigação para pagamento" value={target} onChange={e=>setTarget(e.target.value)}><option value="">Selecione</option>{visibleDues.filter(d=>d.remainingCents>0n).map(d=><option key={d.id} value={d.id}>{d.name} · {formatFinancialDate(d.date)} · {formatBRL(d.remainingCents)}</option>)}</select></label>
 <label>Movimentação realizada<select required aria-label="Pagamento realizado" value={eventId} onChange={e=>setEventId(e.target.value)}><option value="">Selecione</option>{state.events.filter(e=>paymentCapacity(state,e.id,today)>(position.used.get(e.id)??0n)).map(e=><option key={e.id} value={e.id}>{e.description} · {formatFinancialDate(e.competenceDate)} · {formatBRL(paymentCapacity(state,e.id,today)-(position.used.get(e.id)??0n))}</option>)}</select></label>
 <label>Valor a vincular (R$)<input required inputMode="decimal" aria-label="Valor vinculado" value={allocation} onChange={e=>setAllocation(e.target.value)}/></label>{error?<p className="form-error" role="alert">{error}</p>:null}<footer className="dialog-actions"><button type="button" className="button button--ghost" disabled={busy} onClick={()=>{setDialog(null);setError('');}}>Cancelar</button><button className="button button--primary" disabled={!ready||busy||!target||!eventId}>Vincular pagamento</button></footer></form></DialogFrame>:null}
 {mode==='debt'&&records.some(r=>r.kind==='renegotiation')?<details className="liability-action"><summary>Histórico de renegociações</summary>{records.filter((r):r is Renegotiation=>r.kind==='renegotiation').map(r=><article className="budget-row" key={r.id}><strong>{records.find((d):d is Debt=>d.kind==='debt'&&d.id===r.debtId)?.name??'Dívida'} · {formatFinancialDate(r.date)}</strong><p>{formatBRL(BigInt(r.previousCents))} → {formatBRL(BigInt(r.totalCents))} · {r.installments} parcela(s)</p><p>{r.reason} · {position.invalid.includes(r.id)?'Revisão necessária':'Acordo registrado'}</p></article>)}</details>:null}
 {dialog==='renegotiate'?<DialogFrame wide title="Renegociar dívida" onClose={()=>{if(!busy){setDialog(null);setError('');}}}>
 <form className="liability-form" onSubmit={e=>{e.preventDefault();void renegotiate();}}>
 <p className="form-note liability-full">{selectedGroup?.name} · Saldo atual: {formatBRL(selectedOutstanding)}. Informe o total aceito pelo credor, incluindo encargos. Não há contratação nem movimentação bancária automática.</p>
 <label>Novo total do acordo (R$)<input required inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
 <label>Primeiro vencimento<input required type="date" min={today} value={firstDue} onChange={e=>setFirstDue(e.target.value)}/></label>
 <label>Número de parcelas<input required type="number" min="1" max="120" value={installments} onChange={e=>setInstallments(e.target.value)}/></label>
 <label>Referência / motivo do acordo<input required maxLength={120} value={reason} onChange={e=>setReason(e.target.value)}/></label>
 {error?<p role="alert" className="form-error">{error}</p>:null}<footer className="dialog-actions"><button type="button" className="button button--ghost" disabled={busy} onClick={()=>setDialog(null)}>Cancelar</button><button className="button button--primary" disabled={busy}>Registrar acordo</button></footer></form></DialogFrame>:null}
 {dialog==='advance'?<DialogFrame wide title="Antecipar parcelas" onClose={()=>{if(!busy){setDialog(null);setError('');}}}>
 <form className="liability-form" onSubmit={e=>{e.preventDefault();void advance();}}>
 <p className="form-note liability-full">{selectedGroup?.name} · Parcelas futuras em aberto: {formatBRL(advanceable)}. Vincule uma despesa já realizada; o valor será distribuído pelas próximas parcelas em ordem de vencimento, sem criar outro lançamento. Descontos dependem de acordo confirmado.</p>
 <label>Pagamento realizado<select required value={eventId} onChange={e=>setEventId(e.target.value)}><option value="">Selecione</option>{state.events.filter(e=>paymentCapacity(state,e.id,today)>(position.used.get(e.id)??0n)).map(e=><option key={e.id} value={e.id}>{e.description} · {formatBRL(paymentCapacity(state,e.id,today)-(position.used.get(e.id)??0n))}</option>)}</select></label>
 <label>Valor antecipado (R$)<input required inputMode="decimal" value={allocation} onChange={e=>setAllocation(e.target.value)}/></label>
 {error?<p role="alert" className="form-error">{error}</p>:null}<footer className="dialog-actions"><button type="button" className="button button--ghost" disabled={busy} onClick={()=>setDialog(null)}>Cancelar</button><button className="button button--primary" disabled={busy||!eventId}>Confirmar antecipação</button></footer></form></DialogFrame>:null}
 {!dialog&&error?<p role="alert" className="form-error">{error}</p>:null}{notice?<p role="status">{notice}</p>:null}
 </section>;
}

export function LiabilityBackupPanel({ownerId,serverId}:{ownerId:string;serverId?:string}){
 const store=useMemo(()=>new LiabilityStore(ownerId,serverId??'local'),[ownerId,serverId]);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function run(fn:()=>Promise<void>,message:string){if(busy)return;setBusy(true);setError('');setNotice('');try{await fn();setNotice(message);}catch(e){setError(e instanceof Error?e.message:'Não foi possível concluir.');}finally{setBusy(false);}}
 async function download(){await run(async()=>{const json=await store.exportBackup();const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='atlas-dividas-cartoes.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);},'Cópia de compromissos exportada.');}
 async function restore(file:File|undefined){if(!file||!window.confirm('Recuperar a cópia neste dispositivo, somente se o destino estiver vazio ou idêntico?'))return;await run(async()=>{if(file.size>5*1024*1024)throw new Error('Arquivo excede 5 MiB.');await store.restoreBackup(await file.text());},'Cópia local de compromissos recuperada.');}
 return <details className="budget-backup"><summary>Backup de dívidas e cartões</summary><p className="form-note">Inclui dívidas, cartões, acordos, antecipações e metas. Cópia local independente e sem criptografia. A recuperação aceita apenas a mesma conta e servidor, em destino vazio ou idêntico.</p><button type="button" className="button button--secondary" disabled={busy} onClick={()=>void download()}>Exportar compromissos</button><label className="recovery-file">Arquivo de compromissos<input type="file" aria-label="Arquivo de compromissos" accept=".json,application/json" disabled={busy} onChange={e=>void restore(e.target.files?.[0])}/></label>{error?<p role="alert" className="form-error">{error}</p>:null}{notice?<p role="status">{notice}</p>:null}</details>;
}
