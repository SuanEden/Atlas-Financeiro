import { confirmUnallocatedConnectedPayment } from '../application/payment-allocation';
import {AuxiliarySyncControls} from '../ui/AuxiliarySyncControls';
import type {AuxiliarySnapshotSyncView} from '../ui/use-auxiliary-sync';
import {loadConnectedBills,suggestConnectedBillPayment,readConfirmedBillPayments,confirmBillPayment,removeBillPaymentLink,dismissBillPayment,type ConfirmedBillPayment,type Payment} from '../application/connected-bills';
import type {FinancialDataset} from '../domain';
import {useEffect,useState,useRef,useCallback} from 'react';
import {CreditCard,RefreshCw,Receipt,ShoppingBag,Settings} from 'lucide-react';
import {formatBRL} from '../domain';
import {formatFinancialDate} from '../ui/financial-view';
import {connectedCards,summarizeReportedCardBalances,type ConnectedCard} from '../application/connected-cards';
import {cardActivity} from '../application/card-activity';
import {bankTheme,cardThemeStyle,cardThemes} from '../ui/card-themes';
import {useCardAppearance} from '../ui/use-card-appearance';
import {DialogFrame} from '../ui/Forms';
import {CardPalette} from '../ui/CardPalette';
import {enrichBankConnections,validateBankConnections} from './bank-connections';
type Reader={readBank(resource:'connections'|'item'|'accounts'|'transactions',id?:string):Promise<unknown>;readBills?(id:string,page:number):Promise<unknown>};
type Result={bank:string;cards:ConnectedCard[];error:boolean;partial:boolean};
const money=(v:bigint|null)=>v===null?'Não informado':formatBRL(v);
const date=(v:string|null)=>v===null?'Não informado':formatFinancialDate(v);
export function ConnectedCardsPanel({controller,online,scope,debtOnly=false,financialData,paymentSync}:{controller:Reader;online:boolean;scope:string;debtOnly?:boolean;financialData?:FinancialDataset;paymentSync?:AuxiliarySnapshotSyncView}){
 const [results,setResults]=useState<Result[]>([]),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);
 const {themes,choose,error:appearanceError}=useCardAppearance(scope,'connected');
 const generation=useRef(0);
 const refresh=useCallback(async()=>{
  if(!online||navigator.onLine===false)return;
  const epoch=++generation.current;setBusy(true);
  let next:Result[];
  try{const banks=await enrichBankConnections(validateBankConnections(await controller.readBank('connections')),id=>controller.readBank('item',id));next=await Promise.all(banks.map(async bank=>{
   try{const result=connectedCards(await controller.readBank('accounts',bank.id),bank.name,bank.id);return {bank:bank.name,...result,error:false};}
   catch{return {bank:bank.name,cards:[],error:true,partial:false};}
  }));}catch{next=[{bank:'Conexões bancárias',cards:[],error:true,partial:false}];}
  if(generation.current!==epoch)return;
  setResults(next);setLoaded(true);setBusy(false);
 },[controller,online]);
 useEffect(()=>{if(!online){generation.current++;setBusy(false);setResults([]);setLoaded(false);return;}void refresh();const run=()=>void refresh();window.addEventListener('online',run);return()=>{generation.current++;window.removeEventListener('online',run);};},[online,refresh]);
 const cards=results.flatMap(result=>result.cards);
 const failures=results.filter(result=>result.error||result.partial);
 const reported=summarizeReportedCardBalances(cards,failures.length>0);
 const bankSummary=loaded&&!busy&&online&&cards.length>0?<div className="forecast-grid" aria-label="Resumo de saldos informados pelo banco"><div><span>Saldos positivos informados</span><strong>{money(reported.positiveCents)}</strong><small>{reported.complete?'Consulta recebida':'Consulta parcial'} · não é dívida confirmada</small></div><div><span>Saldos credores informados</span><strong>{money(reported.creditCents)}</strong><small>{reported.unknownCount} cartão(ões) sem saldo informado</small></div></div>:null;
 if(debtOnly)return <section className="liability-action connected-debt-panel" aria-label="Saldos de cartões conectados"><div className="section-heading"><div><p className="section-kicker">Open Finance · somente leitura</p><h3>Saldos bancários dos cartões</h3></div><button type="button" className="button button--secondary" disabled={busy||!online} onClick={()=>void refresh()}><RefreshCw size={16}/>Atualizar</button></div><p className="form-note">Valores informados pelos bancos, não necessariamente faturas fechadas. Não são somados aos compromissos manuais para evitar duplicidades. Pagamentos e vencimentos dependem da confirmação bancária.</p>{bankSummary}{!online?<p>Entre online para consultar.</p>:busy?<p role="status">Consultando cartões…</p>:loaded&&cards.length===0&&failures.length===0?<p>Nenhum cartão retornado.</p>:null}{failures.length>0?<p role="alert">Consulta incompleta em {failures.map(r=>r.bank).join(', ')}.</p>:null}{cards.map(c=><div className="obligation-row liability-due" key={c.bank+':'+c.id}><span><strong><CreditCard size={16}/> {c.bank} · {c.name}{c.lastFour?' · Final '+c.lastFour:''}</strong><small>Saldo informado pelo banco · Vencimento: {date(c.dueDate)}</small></span><b>{money(c.balanceCents)}</b></div>)}</section>;
 return <section className="connected-cards" aria-label="Cartões conectados ao banco"><div className="section-heading"><div><p className="section-kicker">Open Finance · Pluggy</p><h3>Cartões conectados</h3></div><button type="button" className="button button--secondary" disabled={busy||!online} onClick={()=>void refresh()}><RefreshCw size={16}/>Atualizar cartões</button></div>
 {paymentSync?<AuxiliarySyncControls sync={paymentSync} label="Sincronização das conferências de faturas" description="As correspondências confirmadas só são enviadas à nuvem após autorização. A sincronização não quita faturas nem altera lançamentos ou saldos."/>:null}
 <p className="form-note">Identificados automaticamente nas conexões bancárias autorizadas. Os valores abaixo são informados pelo banco e não são somados às faturas manuais ou ao saldo disponível das contas.</p>
 {bankSummary}
 {!online?<p className="form-note">Entre online para consultar os cartões conectados.</p>:busy?<p role="status">Consultando cartões dos bancos…</p>:loaded&&cards.length===0&&failures.length===0?<p className="compact-empty">Nenhum cartão de crédito retornado pelos bancos conectados.</p>:null}
 {failures.length>0?<p className="warning-copy" role="alert">Consulta incompleta em {failures.map(r=>r.bank).join(', ')}. Confira a conexão em Bancos ou tente atualizar.</p>:null}
 {appearanceError?<p role="alert">{appearanceError}</p>:null}<div className="connected-card-grid">{cards.map(c=><article className="connected-credit-card atlas-card-tile" style={cardThemeStyle(c.bank,themes[c.id])} key={c.bank+':'+c.id}>
 <div className="connected-card-head"><CreditCard size={25}/><div><strong>{c.name}</strong><small>{c.bank}{c.brand?' · '+c.brand:''}{c.lastFour?' · Final '+c.lastFour:''}</small></div><span className="connected-card-tag">Banco</span></div>
 <div className="connected-card-balance"><span>Saldo em aberto informado</span><strong>{money(c.balanceCents)}</strong></div>
 <div className="connected-card-values"><span>Limite total <b>{money(c.limitCents)}</b></span><span>Limite disponível <b>{money(c.availableCents)}</b></span><span>Vencimento informado <b>{date(c.dueDate)}</b></span><span>Fechamento informado <b>{date(c.closingDate)}</b></span></div>
 {c.limitCents!==null&&c.availableCents!==null&&c.limitCents>0n&&c.availableCents>=0n&&c.availableCents<=c.limitCents?<div><p className="form-note">Utilização do limite: {Number((c.limitCents-c.availableCents)*10000n/c.limitCents)/100}%</p><progress aria-label="Utilização do limite" max={10000} value={Number((c.limitCents-c.availableCents)*10000n/c.limitCents)} style={{width:'100%',accentColor:(cardThemes.find(t=>t.id===themes[c.id])??bankTheme(c.bank)).accent}}/></div>:null}
 <CardActivity controller={controller} card={c} scope={scope} online={online} financialData={financialData} appearance={themes[c.id]??""} onAppearance={value=>choose(c.id,value)}/>
 <p className="form-note">{c.status==='BLOCKED'?'Bloqueado · ':c.status==='CANCELLED'?'Cancelado · ':''}{c.updatedAt?'Dados bancários de '+new Date(c.updatedAt).toLocaleString('pt-BR'):'Data de atualização não informada'}</p>
 </article>)}</div></section>;
}

function CardActivity({controller,card,scope,online,appearance,onAppearance,financialData}:{controller:Reader;card:ConnectedCard;scope:string;online:boolean;appearance:string;onAppearance:(value:string)=>void;financialData:FinancialDataset|undefined}){
 const [data,setData]=useState<ReturnType<typeof cardActivity>|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const [tab,setTab]=useState<'activity'|'bills'|'manage'|null>(null);
 const generation=useRef(0);
 useEffect(()=>{generation.current++;setData(null);setBusy(false);setError(false);return()=>{generation.current++;};},[card.id,online]);
 async function load(){if(!online||busy)return;const epoch=++generation.current;setBusy(true);setError(false);setData(null);try{const result=cardActivity(await controller.readBank('transactions',card.id),card.id);if(epoch===generation.current)setData(result);}catch{if(epoch===generation.current)setError(true);}finally{if(epoch===generation.current)setBusy(false);}}
 return <div className="card-activity"><div className="liability-toolbar"><button type="button" className="button button--secondary" aria-pressed={tab==='activity'} onClick={()=>setTab(tab==='activity'?null:'activity')}><ShoppingBag size={18}/>Compras e movimentações</button><button type="button" className="button button--secondary" aria-pressed={tab==='bills'} onClick={()=>setTab(tab==='bills'?null:'bills')}><Receipt size={18}/>Faturas</button><button type="button" className="button button--secondary" aria-pressed={tab==='manage'} onClick={()=>setTab(tab==='manage'?null:'manage')}><Settings size={18}/>Gerenciar</button></div>
 {tab==='manage'?<DialogFrame wide title={'Gerenciar '+card.bank+' · '+card.name} onClose={()=>setTab(null)}><div className="atlas-card-settings"><div className="atlas-card-settings-preview" style={cardThemeStyle(card.bank,appearance)}><CreditCard size={26}/><strong>{card.name}</strong><small>{card.bank}{card.lastFour?' · Final '+card.lastFour:''}</small><span>Saldo em aberto informado</span><b>{money(card.balanceCents)}</b></div><h3>Identidade visual</h3><CardPalette value={appearance} onChange={onAppearance}/><p className="form-note">A preferência é salva neste navegador. Os dados bancários são somente leitura.</p><footer className="dialog-actions"><button type="button" className="button button--primary" onClick={()=>setTab(null)}>Concluir</button></footer></div></DialogFrame>:tab==='bills'?<ConnectedBills controller={controller} card={card} scope={scope} online={online} financialData={financialData}/>:tab==='activity'?<><button className="button button--secondary" type="button" disabled={!online||busy} onClick={()=>void load()}>{busy?'Consultando…':'Consultar movimentações do cartão'}</button>
 {error?<p role="alert" className="warning-copy">Não foi possível consultar as movimentações.</p>:null}
 {data?<><p className="form-note">Prévia da primeira página bancária. Nenhum lançamento é gravado. {data.partial?'Consulta parcial; alguns registros foram omitidos ou existem outras páginas.':''}</p>{data.rows.length===0?<p>Nenhuma movimentação válida retornada.</p>:data.rows.map(r=><div className="obligation-row" key={r.id}><span><strong>{r.description}</strong><small>{date(r.date)} · {r.category??'Sem categoria'} · {r.status??'Situação não informada'}{r.installment?' · '+r.installment:''}</small></span><b>{money(r.amountCents)}</b></div>)}</>:null}</>:null}
 </div>;
}

function ConnectedBills({controller,card,scope,online,financialData}:{controller:Reader;card:ConnectedCard;scope:string;online:boolean;financialData:FinancialDataset|undefined}){
 const [links,setLinks]=useState<ConfirmedBillPayment[]>([]),[linkError,setLinkError]=useState('');
 useEffect(()=>{const read=()=>{try{setLinks(readConfirmedBillPayments(localStorage,scope));setLinkError('');}catch{setLinkError('Não foi possível abrir os vínculos locais de pagamento.');}};read();window.addEventListener('storage',read);window.addEventListener('atlas:card-payment-links-changed',read);return()=>{window.removeEventListener('storage',read);window.removeEventListener('atlas:card-payment-links-changed',read);};},[scope]);
 async function confirmPayment(payment:Payment,eventId:string){if(!financialData||!online||!window.confirm('Confirmar que este pagamento informado pelo banco corresponde ao lançamento existente? Nenhum saldo será alterado.'))return;try{const run=()=>{setLinks(confirmBillPayment(localStorage,scope,card.id,payment,card.bank,financialData,eventId));window.dispatchEvent(new Event('atlas:card-payment-links-changed'));};await confirmUnallocatedConnectedPayment(scope,eventId,run);}catch(e){setLinkError(e instanceof Error?e.message:'Vínculo não confirmado.');}}
 async function unlink(paymentId:string){if(!window.confirm('Remover apenas a conferência do pagamento, preservando todos os lançamentos?'))return;try{const run=()=>{dismissBillPayment(localStorage,scope,card.id,paymentId);setLinks(removeBillPaymentLink(localStorage,scope,card.id,paymentId));window.dispatchEvent(new Event('atlas:card-payment-links-changed'));};if(navigator.locks)await navigator.locks.request('atlas-card-payment-links:'+scope,run);else run();}catch(e){setLinkError(e instanceof Error?e.message:'Não foi possível remover.');}}
 const currentMonth=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit'}).format(new Date());
 const [billFilter,setBillFilter]=useState<'month'|'all'>('month');
 const [data,setData]=useState<Awaited<ReturnType<typeof loadConnectedBills>>|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 useEffect(()=>{let active=true;setData(null);setError(false);setBusy(false);if(!online||!controller.readBills)return()=>{active=false;};
  setBusy(true);void loadConnectedBills(page=>controller.readBills!(card.id,page)).then(result=>{if(active)setData(result);}).catch(()=>{if(active)setError(true);}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};
 },[controller,card.id,online]);
 return <section className="connected-bills-list" aria-label="Faturas bancárias">
 <p className="form-note">Saldo informado: {money(card.balanceCents)} · Vencimento informado: {date(card.dueDate)}. Os pagamentos podem pertencer a ciclos anteriores; não são baixas automáticas nem novas despesas.</p>
 {!online?<p>Entre online para consultar as faturas.</p>:busy?<p role="status">Consultando faturas bancárias…</p>:error?<p role="alert">O banco não disponibilizou as faturas detalhadas nesta consulta.</p>:!controller.readBills?<p>Consulta detalhada indisponível neste ambiente.</p>:data?.bills.length===0?<p>Nenhuma fatura detalhada retornada pelo banco.</p>:null}
 {linkError?<p role="alert">{linkError}</p>:null}<p className="form-note">Confirmações de correspondência são salvas neste navegador, não significam quitação da fatura e não alteram os saldos.</p>
 {data?.partial?<p role="alert">Consulta parcial; alguns registros não puderam ser validados.{data.refused.length?' Faturas recusadas: '+data.refused.join(', ')+'.':''}</p>:null}
 {data?<div className="nexo-due-filters"><button type="button" className="button button--secondary" aria-pressed={billFilter==='month'} onClick={()=>setBillFilter('month')}>Este mês</button><button type="button" className="button button--secondary" aria-pressed={billFilter==='all'} onClick={()=>setBillFilter('all')}>Todas as faturas</button></div>:null}
 {data&&billFilter==='month'&&!data.bills.some(b=>b.dueDate.slice(0,7)===currentMonth)?<p className="form-note">Nenhuma fatura detalhada com vencimento neste mês. Isso não confirma quitação.</p>:null}
 {data?.bills.filter(b=>billFilter==='all'||b.dueDate.slice(0,7)===currentMonth).map(b=><article key={b.id} className="bank-import-match"><strong>Fatura · {date(b.dueDate)}{b.dueDate.slice(0,7)===currentMonth?' · Este mês':''}</strong><p className="form-note">{b.closingDate?'Fechamento informado: '+date(b.closingDate)+'. ':'Fechamento não informado. '}Situação de quitação: conferir com o banco.</p><div className="budget-values"><span>Total informado da fatura <b>{money(b.totalCents)}</b></span><span>Pagamento mínimo <b>{money(b.minimumCents)}</b></span></div>
 {b.payments.length?<><small>Pagamentos informados pelo banco neste ciclo</small>{b.payments.map(p=>{const match=financialData?suggestConnectedBillPayment(p,card.bank,financialData):undefined;const link=links.find(l=>l.cardId===card.id&&l.paymentId===p.id);const valid=link&&match?.id===link.eventId&&link.date===p.date&&link.amountCents===p.amountCents.toString();return <div key={p.id} className="obligation-row bill-payment-row"><span><strong>{money(p.amountCents)}</strong><small>{date(p.date)}{valid?' · Correspondência conferida':link?' · Vínculo divergente; revise':match?' · Possível correspondência no extrato: '+match.description:' · Sem correspondência única confirmada'}</small></span>{link?<button type="button" className="button button--secondary" onClick={()=>void unlink(p.id)}>Remover vínculo</button>:match&&!data.partial&&!linkError?<button type="button" className="button button--secondary" onClick={()=>void confirmPayment(p,match.id)}>Confirmar vínculo</button>:null}</div>})}</>:<small>Sem pagamentos informados para este ciclo.</small>}</article>)}
 </section>;
}
