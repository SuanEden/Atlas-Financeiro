/* Tela Bancos no celular (etapa 5 de docs/PLANO_LAYOUT_CELULAR.md). Estado e ações são os de
   PluggyReadPanel; aqui fica só a forma de mostrar. */
import {useState,type CSSProperties,type ReactNode} from 'react';
import {AlertTriangle,ArrowDownLeft,ArrowUpRight,CheckCircle2,ChevronRight,PiggyBank,SlidersHorizontal,Wallet,type LucideIcon} from 'lucide-react';
import type {BankImportCandidate} from '../application';
import {Sheet} from '../ui/PhoneLists';
import {NexoSelect} from '../ui/NexoSelect';
import {NexoDateField} from '../ui/NexoDateField';
import {BankInstitutionLogo} from './BankInstitutionLogo';
import type {BankConnection,BankReadProbe} from './bank-connections';
import type {ApprovedBankLink} from './approved-bank-imports';
import type {BankRow,CloudBankImport,Review} from './PluggyReadPanel';
import '../ui/phone-lists.css';
import './phone-banks.css';

const money=(amount:number)=>amount.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const day=(date:string)=>/^\d{4}-\d{2}-\d{2}/.test(date)?date.slice(8,10)+'/'+date.slice(5,7):date;
const statusText=(status:string)=>({UPDATED:'Conexão atualizada',UPDATING:'Banco atualizando agora',LOGIN_ERROR:'Precisa autorizar de novo',OUTDATED:'Conexão desatualizada',WAITING_USER_INPUT:'Banco aguardando você'} as Record<string,string>)[status]??'Conexão: '+status;

function Row({lead,color='var(--muted)',title,subtitle,good=false,end,disabled,pressed,onClick}:{lead:ReactNode;color?:string;title:string;subtitle:string;good?:boolean;end?:ReactNode;disabled?:boolean;pressed?:boolean;onClick?:(()=>void)|undefined}){
  const inner=<><span className="nx-item-icon" aria-hidden="true">{lead}</span><span className="nx-item-main"><b>{title}</b><small className={good?'is-income':''}>{subtitle}</small></span>{end===undefined?<ChevronRight className="nx-bank-go" size={20} aria-hidden="true"/>:end}</>;
  const style={'--cat':color} as CSSProperties;
  return onClick?<button type="button" className="nx-item" style={style} disabled={disabled} aria-pressed={pressed} onClick={onClick}>{inner}</button>:<div className="nx-item" style={style}>{inner}</div>;
}
function Head({icon:Icon,color='var(--accent)',name,amount,info}:{icon:LucideIcon;color?:string;name:string;amount?:ReactNode;info:string}){
  return <div className="movement-main nx-detail-head" style={{'--cat':color} as CSSProperties}>
    <span className="nx-detail-icon" aria-hidden="true"><Icon size={30}/></span>
    <span className="movement-name-line"><strong>{name}</strong></span>
    {amount!==undefined?<span className="movement-amount">{amount}</span>:null}
    <small>{info}</small>
  </div>;
}

export type PhoneBanksProps={
  importTarget?:CloudBankImport|undefined;online:boolean;
  banks:BankConnection[];loading:boolean;connectionError:string;onRetry:()=>void;
  item:{id:string;name:string;status:string}|null;accounts:BankRow[];selected:string;transactions:BankRow[];
  autoLinks:ApprovedBankLink[];mapping:string;fromDate:string;review:Review|null;confirmed:boolean;distinct:string[];
  busy:'bank'|'account'|'review'|'commit'|null;progress:string;error:string;notice:string;
  probes:BankReadProbe[];probing:boolean;
  connect:ReactNode;care:ReactNode;
  onProbe:()=>void;onBank:(bank:BankConnection)=>void;onAccount:(id:string)=>void;
  onCloseBank:()=>void;onCloseAccount:()=>void;onCloseReview:()=>void;
  onMapping:(value:string)=>void;onFromDate:(value:string)=>void;onAnalyze:()=>void;onActivate:()=>void;onDeactivate:(id:string)=>void;
  onConfirmed:(value:boolean)=>void;onDistinct:(key:string,value:boolean)=>void;onLink:(candidate:BankImportCandidate,eventId:string)=>void;onCommit:()=>void;
};

export function PhoneBanks(p:PhoneBanksProps){
  const [careOpen,setCareOpen]=useState(false),[all,setAll]=useState('');
  const target=p.importTarget,locked=!!p.busy;
  const bankName=(id:string)=>p.banks.find(b=>b.id===id)?.name??'Conexão vinculada';
  const localName=(id:string)=>target?.accounts.find(a=>a.id===id)?.name??'Conta indisponível';
  const linkOf=(id:string)=>p.autoLinks.find(l=>l.pluggyAccountId===id);
  const account=p.accounts.find(a=>a.id===p.selected),accountName=account?.name||account?.type||'Conta bancária';
  const link=linkOf(p.selected);
  const review=p.review,toImport=review?review.preflight.newCount+p.distinct.length:0;
  /* Nas janelas compridas o aviso fica no fim: traz para a tela. */
  const reveal=(el:HTMLElement|null)=>el?.scrollIntoView?.({block:'nearest'});
  const feedback=<>
    {p.notice?<p ref={reveal} role="status" className="bank-import-success"><CheckCircle2 size={18} aria-hidden="true"/>{p.notice}</p>:null}
    {p.error?<div ref={reveal} role="alert" className="bank-import-error"><AlertTriangle size={19} aria-hidden="true"/><div><strong>Não foi possível concluir</strong><p>{p.error}</p><p>Consultar não cria lançamentos. O que já foi salvo não é repetido.</p></div></div>:null}
  </>;
  const sheetOpen=!!p.item||careOpen;
  return <section className="nx-phone nx-banks" aria-label="Importação bancária Pluggy">
    <section className="nx-hero" aria-label="Resumo dos bancos">
      <div className="nx-hero-top"><span>Seus bancos</span></div>
      {!p.online?<strong className="is-pending">Sem internet</strong>:p.loading?<strong className="is-pending" role="status">Consultando…</strong>:p.connectionError?<strong className="is-pending">Não deu para consultar</strong>:<strong>{p.banks.length===0?'Nenhum ainda':p.banks.length+(p.banks.length===1?' conectado':' conectados')}</strong>}
      {target?<p>{p.autoLinks.length?<>Importando sozinho: <b className="is-income">{p.autoLinks.length+(p.autoLinks.length===1?' conta':' contas')}</b></>:'Importação automática desligada'}</p>:null}
    </section>
    {p.connectionError&&p.online?<div role="alert" className="bank-import-error"><AlertTriangle size={19} aria-hidden="true"/><div><p>{p.connectionError}</p><button type="button" className="button button--secondary" disabled={locked} onClick={p.onRetry}>Tentar de novo</button></div></div>:null}
    {p.banks.map(bank=>{const auto=p.autoLinks.some(l=>l.itemId===bank.id);return <Row key={bank.id} color="var(--accent)" lead={<BankInstitutionLogo imageUrl={bank.imageUrl} name={bank.name}/>} title={bank.name} good={auto} subtitle={p.busy==='bank'?'Consultando…':auto?'Importa sozinho':'Toque para conferir'} disabled={locked||!p.online} onClick={()=>p.onBank(bank)}/>;})}
    {p.connect}
    <Row lead={<SlidersHorizontal size={20}/>} title="Cuidar das conexões" subtitle="Testar, vincular, autorizações" onClick={()=>setCareOpen(true)}/>
    <p className="nx-detail-note">Olhar o banco não muda seus lançamentos.</p>
    {sheetOpen?null:feedback}

    {careOpen?<Sheet title="Cuidar das conexões" onClose={()=>setCareOpen(false)}><div className="nx-bank-sheet">
      {p.care}
      <button type="button" className="button button--secondary nx-wide" disabled={!p.online||locked||p.probing||p.loading||!!p.connectionError||!p.banks.length} onClick={p.onProbe}>{p.probing?'Verificando…':'Testar conexões'}</button>
      <p className="nx-detail-note">O teste só consulta: não atualiza bancos nem registra valores.</p>
      {p.probes.map((probe,i)=><p key={i} className="nx-detail-note"><b>{probe.name}</b> — {probe.state==='consulted'?'Respondeu: '+probe.accounts+' conta(s)':probe.state==='authorization_required'?'Precisa autorizar de novo':'Consulta não confirmada'}</p>)}
      {p.autoLinks.length?<h3>Importando sozinho neste celular</h3>:null}
      {p.autoLinks.map(l=><div className="nx-bank-link" key={l.pluggyAccountId}><span><b>{bankName(l.itemId)} · {localName(l.atlasAccountId)}</b><small>Só movimentações depois de {day(l.activatedOn)}</small></span><button type="button" className="button button--secondary" disabled={locked} onClick={()=>p.onDeactivate(l.pluggyAccountId)}>Desligar</button></div>)}
      {feedback}
    </div></Sheet>:null}

    {p.item&&!p.selected?<Sheet key="bank" title={p.item.name} onClose={p.onCloseBank}><article className="history-row nx-detail">
      <Head icon={Wallet} name={p.item.name} info={statusText(p.item.status)}/>
      {p.accounts.length===0?<p className="nx-detail-note">Nenhuma conta em reais para importar.</p>:p.accounts.map((a,i)=>{const l=a.id?linkOf(a.id):undefined,Icon=/SAVINGS/i.test(a.subtype??'')?PiggyBank:Wallet;return <Row key={a.id??i} color="var(--accent)" lead={<Icon size={20}/>} title={a.name||a.type||'Conta bancária'} good={!!l} subtitle={l?'Importa sozinho desde '+day(l.activatedOn):'Ver movimentações'} disabled={!a.id||locked} onClick={()=>a.id&&p.onAccount(a.id)}/>;})}
      {p.busy==='account'?<p role="status" className="nx-detail-note">Consultando movimentações…</p>:null}
      <span className="nx-detail-note">Cartões ficam em “Cartões e faturas”.</span>
      {feedback}
    </article></Sheet>:null}

    {p.item&&p.selected&&!review?<Sheet key="account" title={accountName} onClose={p.onCloseAccount}><article className="history-row nx-detail">
      <Head icon={/SAVINGS/i.test(account?.subtype??'')?PiggyBank:Wallet} name={accountName} info={p.item.name+' · só olhando'}/>
      {p.transactions.slice(0,all===p.selected?8:3).map((tx,i)=>{const out=typeof tx.amount==='number'&&tx.amount<0,Icon=out?ArrowUpRight:ArrowDownLeft;return <Row key={tx.id??i} color={out?'var(--muted)':'var(--positive,var(--accent))'} lead={<Icon size={20}/>} title={tx.description||'Sem descrição'} subtitle={tx.date?day(tx.date):'Sem data'} end={<b className={'nx-item-value'+(!out?' is-income':'')}>{typeof tx.amount==='number'?money(tx.amount):'—'}</b>}/>;})}
      {p.transactions.length>3&&all!==p.selected?<button type="button" className="text-button" onClick={()=>setAll(p.selected)}>Ver mais</button>:null}
      <p className="nx-detail-note">{p.transactions.length} movimentação(ões) na primeira página. Importar consulta todas as do período.</p>
      {target?<>
        <div className="nx-bank-field"><span>Guardar na conta</span><NexoSelect variant="account" aria-label="Conta de destino no NEXO Bank" value={p.mapping} onChange={e=>p.onMapping(e.target.value)}><option value="">Escolha uma conta</option>{target.accounts.map(a=><option data-nexo-kind={a.kind} key={a.id} value={a.id}>{a.name}</option>)}</NexoSelect></div>
        <div className="nx-bank-field"><NexoDateField label="A partir de" value={p.fromDate} onChange={p.onFromDate} max={target.context.today()} ariaLabel="Data inicial da importação bancária"/></div>
        {target.syncReconciliations?<button type="button" role="switch" aria-checked={!!link} className="nx-bank-switch" disabled={locked||(!link&&(!p.mapping||!target.canWrite||!target.canTransmit))} onClick={()=>link?p.onDeactivate(p.selected):p.onActivate()}>
          <span><b>Importar sozinho</b><small>{link?'Ligado · vai para '+localName(link.atlasAccountId):!p.mapping?'Escolha a conta primeiro':!target.canWrite||!target.canTransmit?'Precisa de internet e envio à nuvem liberado':'Daqui para frente, com o app aberto'}</small></span><i aria-hidden="true"/>
        </button>:null}
        <p className="nx-detail-note">Confira se o período já não está no saldo inicial da conta.</p>
        {p.busy==='review'?<p role="status" className="nx-detail-note">{p.progress||'Consultando extrato completo…'}</p>:null}
        <button type="button" className="button button--primary nx-wide" disabled={locked||!p.mapping||!p.fromDate} onClick={p.onAnalyze}>{p.busy==='review'?'Conferindo…':'Conferir antes de importar'}</button>
      </>:<p className="nx-detail-note">Aqui só dá para consultar. Para importar, é preciso uma base financeira associada.</p>}
      {feedback}
    </article></Sheet>:null}

    {review&&target?<Sheet key="review" title="Conferir importação" onClose={p.onCloseReview}><article className="history-row nx-detail">
      <Head icon={ArrowDownLeft} name="Novas para importar" amount={review.preflight.newCount} info={'Para '+review.accountName+', desde '+day(review.period)+' · nada foi gravado'}/>
      <p className="nx-detail-note">{review.preview.received} consultadas em {review.preview.pages} página(s) · {review.preflight.existingInDestination} já nesta conta · {review.preflight.existingInOtherAccount} em outra conta</p>
      {review.preflight.existingInOtherAccount>0?<p role="alert" className="bank-import-caution"><AlertTriangle size={17} aria-hidden="true"/> Algumas já estão em {review.preflight.otherAccountNames.join(', ')} e não serão repetidas.</p>:null}
      {review.linked>0?<p role="status" className="nx-detail-note">{review.linked} já conciliada(s).</p>:null}
      {review.preflight.possibleDuplicates?.length?<><h3>Parecem repetidas · {review.preflight.possibleDuplicates.length}</h3><p className="nx-detail-note">Mesma data e valor de algo já anotado. Ficam de fora até você dizer que são duas. Se ficarem dúvidas, não importe o mesmo período em outro aparelho.</p></>:null}
      {review.preflight.possibleDuplicates?.map(row=>{const key=row.candidate.externalKey,two=p.distinct.includes(key);return <div className="nx-bank-duplicate" key={key}>
        <Row color="var(--nexo-warning)" lead={<AlertTriangle size={20}/>} title={row.candidate.description} subtitle={day(row.candidate.date)+' · do banco'} end={<b className="nx-item-value">{money(Number(row.candidate.amountCents)/100)}</b>}/>
        {row.matches.map(match=><div className="nx-bank-link" key={match.id}><span><b>{match.description}</b><small>{day(match.date)} · {match.accountName} · {match.source==='import'?'Importação anterior':match.status==='planned'?'Previsto':'Anotado por você'}</small></span>{match.source==='manual'&&match.status==='confirmed'?<button type="button" className="button button--secondary" disabled={locked||!target.canWrite} onClick={()=>{if(window.confirm('Confirmar que este lançamento e a movimentação do banco são a mesma? O saldo não muda.'))p.onLink(row.candidate,match.id);}}>É a mesma</button>:null}</div>)}
        <button type="button" className={'button nx-wide '+(two?'button--primary':'button--secondary')} aria-pressed={two} disabled={locked} onClick={()=>p.onDistinct(key,!two)}>{two?'São duas · vai importar':'São duas'}</button>
      </div>;})}
      {toImport===0&&!review.preflight.possibleDuplicates?.length?<p role="status" className="nx-detail-note">Não há nada novo neste período. O que já entrou está em Gastos.</p>:null}
      <label className="nx-bank-check"><span>Conferi a conta, a data e o saldo inicial, e autorizo gravar</span><input type="checkbox" checked={p.confirmed} onChange={e=>p.onConfirmed(e.target.checked)}/></label>
      {!target.canWrite?<p role="alert" className="nx-detail-note">Para importar, a sessão precisa estar verificada e a base associada.</p>:target.canTransmit===false?<p className="bank-import-caution"><AlertTriangle size={17} aria-hidden="true"/> Envio à nuvem pausado: fica salvo neste celular, aguardando envio. Mantenha um backup.</p>:null}
      <button type="button" className="button button--primary nx-wide" disabled={!p.confirmed||!target.canWrite||locked||toImport===0} onClick={p.onCommit}>{p.busy==='commit'?'Gravando…':'Importar '+toImport+(toImport===1?' movimentação':' movimentações')}</button>
      {feedback}
    </article></Sheet>:null}
  </section>;
}
