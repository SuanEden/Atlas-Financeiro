import {BankConnectPanel} from './BankConnectPanel';
import {PhoneBanks} from './PhoneBanks';
import {usePhone} from '../ui/use-phone';
import type {BankConnectSession} from '../auth/supabase-adapter';
import {eligibleBankAccounts} from '../application/bank-destination';
import { NexoSelect } from '../ui/NexoSelect';
import {NexoDateField} from '../ui/NexoDateField';
import {readApprovedBankLinks,setApprovedBankLink,removeApprovedBankLink,bankImportChangedEvent,type ApprovedBankLink} from './approved-bank-imports';
import {filterReconciledCandidates,reconcileExistingBankEvent} from './bank-reconciliation';
import {BankInstitutionLogo} from './BankInstitutionLogo';
import {enrichBankConnections,enrichGenericBankNames,validateBankConnections,checkBankConnection,type BankConnection,type BankReadProbe} from './bank-connections';
import { useEffect,useRef,useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Landmark, LoaderCircle, RefreshCw } from 'lucide-react';
import type { CommandContext, LocalCommand } from '../application';
import type { LocalFinancialState } from '../domain';
import { classifyBankImportCandidates, commitBankImportPreview, previewLinkedBankAccount, type BankImportPreflight, type BankImportPreview, type BankLink } from './bank-auto-import';

type BankReader = { canConnectBank?:boolean;linkExistingBank?:()=>Promise<void>;beginBankConnect?:()=>Promise<BankConnectSession>;completeBankConnect?:(attemptId:string,itemId:string)=>Promise<void>;readBank(resource:'connections'|'item'|'accounts'|'transactions',id?:string,after?:string,dateFrom?:string,continuation?:string):Promise<unknown> };
export type CloudBankImport = {
  accounts: LocalFinancialState['accounts'];
  readState: () => Promise<LocalFinancialState>;
  execute: (command: LocalCommand) => Promise<void>;
  context: CommandContext;
  canWrite: boolean;
  canTransmit?: boolean;
  reconciliationScope?:string;
  syncReconciliations?:()=>Promise<{total:number;pending:number}>;
};
export type BankRow = { id?:string; name?:string; status?:string; type?:string; subtype?:string; currencyCode?:string; itemId?:string; description?:string; amount?:number; date?:string };

function rows(payload:unknown):BankRow[]{
  if(!payload||typeof payload!=='object'||!Array.isArray((payload as {results?:unknown}).results))
    throw new Error('O banco não retornou uma lista válida.');
  return (payload as {results:unknown[]}).results.filter((r):r is BankRow=>r!==null&&typeof r==='object');
}
function dayBefore(value:string):string{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new Error('Escolha uma data inicial válida.');
  const date=new Date(value+'T12:00:00Z');
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)throw new Error('Data inicial inválida.');
  date.setUTCDate(date.getUTCDate()-1);
  return date.toISOString().slice(0,10);
}
function thirtyDaysAgo(today:string):string{
  const date=new Date(today+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()-30);
  return date.toISOString().slice(0,10);
}
const money=(amount:number)=>amount.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export type Review={preview:BankImportPreview;preflight:BankImportPreflight;link:BankLink;accountName:string;period:string;linked:number};
export function PluggyReadPanel({controller,importTarget,online}:{controller:BankReader;importTarget?:CloudBankImport;online:boolean}){
  const [autoLinks,setAutoLinks]=useState<ApprovedBankLink[]>(()=>{try{return importTarget?readApprovedBankLinks(localStorage,importTarget.context.userId,importTarget.reconciliationScope??'local'):[];}catch{return [];}});
  const phone=usePhone();
  const [autoConsent,setAutoConsent]=useState(false);
  const [item,setItem]=useState<{id:string;name:string;status:string}|null>(null);
  const [accounts,setAccounts]=useState<BankRow[]>([]);
  const [selected,setSelected]=useState('');
  const [transactions,setTransactions]=useState<BankRow[]>([]);
  const [mapping,setMapping]=useState('');
  const [fromDate,setFromDate]=useState(()=>thirtyDaysAgo(importTarget?.context.today()??new Date().toISOString().slice(0,10)));
  const [review,setReview]=useState<Review|null>(null);
  const [confirmed,setConfirmed]=useState(false);
  const [distinct,setDistinct]=useState<string[]>([]);
  const [busy,setBusy]=useState<'bank'|'account'|'review'|'commit'|null>(null);
  const [progress,setProgress]=useState('');
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const probeEpoch=useRef(0);
  const [probes,setProbes]=useState<BankReadProbe[]>([]),[probing,setProbing]=useState(false);
  const [banks,setBanks]=useState<BankConnection[]>([]),[connectionError,setConnectionError]=useState(''),[connectionLoading,setConnectionLoading]=useState(false),[connectionCheck,setConnectionCheck]=useState(0);
  useEffect(()=>{
    let active=true;probeEpoch.current++;setProbes([]);setProbing(false);setBanks([]);setConnectionError('');setConnectionLoading(false);setItem(null);setSelected('');setAccounts([]);setTransactions([]);setReview(null);setConfirmed(false);setAutoConsent(false);setMapping('');
    if(online){setConnectionLoading(true);void controller.readBank('connections').then(validateBankConnections).then(async list=>{if(!active)return;setBanks(list);const enriched=await enrichBankConnections(list,id=>controller.readBank('item',id));if(active)setBanks(enriched);const named=await enrichGenericBankNames(enriched,id=>controller.readBank('accounts',id));if(active)setBanks(named);}).catch(reason=>{if(active){const message=reason instanceof Error?reason.message:'';const safe=['Sessão bancária expirada. Entre novamente com Google (HTTP 401).','Gateway bancário indisponível no servidor (HTTP 404).','Integração bancária indisponível. Confira a configuração do gateway (HTTP 503).','Configuração bancária incompleta no servidor. Confira os secrets da Pluggy (HTTP 503).','Serviço bancário temporariamente indisponível (HTTP 503). Tente novamente mais tarde.','A sessão Google não está autorizada a consultar os bancos (HTTP 403).','Não foi possível alcançar o gateway bancário. Verifique a conexão e tente novamente.','A sessão mudou durante a consulta.','A sessão bancária não está autorizada.','Lista de conexões inválida.','Conexão inválida.'];setConnectionError(safe.includes(message)||/^Consulta bancária indisponível \(HTTP \d{3}( \/ Pluggy \d{3})?\)\.$/.test(message)?message:'Não foi possível consultar as conexões. Confira a sessão Google e tente novamente.');}}).finally(()=>{if(active)setConnectionLoading(false);});}
    return()=>{active=false;probeEpoch.current++;};
  },[controller,online,connectionCheck]);
  async function probeConnections(){
    if(!online||busy||probing||connectionLoading||connectionError||!banks.length)return;
    const epoch=++probeEpoch.current;
    const current=()=>probeEpoch.current===epoch;
    setProbing(true);setProbes([]);
    try{const result:BankReadProbe[]=[];for(const bank of banks){if(!current())return;const row=await checkBankConnection(bank,(resource,id)=>controller.readBank(resource,id),current);if(!row||!current())return;result.push(row);setProbes([...result]);}}
    finally{if(current())setProbing(false);}
  }

  function invalidate(){
    setAutoConsent(false);setDistinct([]);setReview(null);setConfirmed(false);setError('');setNotice('');setProgress('');
  }
  async function run(kind:NonNullable<typeof busy>,operation:()=>Promise<void>){
    if(busy||probing||!online)return;
    setBusy(kind);setError('');setNotice('');
    try{await operation();}
    catch(reason){if(kind!=='commit')setReview(null);setConfirmed(false);setError(reason instanceof Error?reason.message:'Não foi possível concluir a operação.');}
    finally{setBusy(null);}
  }
  function chooseBank(bank:BankConnection){
    void run('bank',async()=>{
      invalidate();
      setSelected('');setAccounts([]);setTransactions([]);setMapping('');
      const raw=await controller.readBank('item',bank.id) as BankRow;
      if(raw.status==='LOGIN_ERROR')throw new Error('O banco exige nova autorização na Pluggy.');
      const available=rows(await controller.readBank('accounts',bank.id));
      setItem({id:bank.id,name:bank.name,status:raw.status||'Não informado'});
      setAccounts(available.filter(a=>a.type==='BANK'&&a.currencyCode==='BRL'));
    });
  }
  function chooseAccount(id:string){
    void run('account',async()=>{
      invalidate();setSelected('');setTransactions([]);setMapping('');
      const response=await controller.readBank('transactions',id);
      const firstPage=rows(response);
      setTransactions(firstPage);
      setSelected(id);
    });
  }
  async function analyze(){
    if(!importTarget||!item||!selected||!mapping||!fromDate||busy)return;
    await run('review',async()=>{
      invalidate();
      if(!eligibleBankAccounts(await importTarget.readState(),importTarget.context.userId).some(account=>account.id===mapping))
        throw new Error('A conta de destino não existe no NEXO Bank.');
      if(fromDate>importTarget.context.today())throw new Error('A data inicial não pode estar no futuro.');
      const link={itemId:item.id,pluggyAccountId:selected,atlasAccountId:mapping,activatedOn:dayBefore(fromDate)};
      const preview=await previewLinkedBankAccount(link,{
        readPage:(id,after,from,continuation)=>controller.readBank('transactions',id,after,from,continuation),
        readState:importTarget.readState,execute:importTarget.execute,context:importTarget.context,
        onProgress:(pages,total)=>setProgress('Consultando página '+pages+' · '+total+' movimentações verificadas'),
      });
      await importTarget.syncReconciliations?.();
      const current=await importTarget.readState();
      const {remaining,linked}=await filterReconciledCandidates(localStorage,importTarget.context.userId,importTarget.reconciliationScope??'local',preview.candidates,current,mapping);
      const preflight=await classifyBankImportCandidates(remaining,current,mapping,importTarget.context.userId);
      setReview({link,preview:{...preview,candidates:remaining},preflight,linked,accountName:importTarget.accounts.find(account=>account.id===mapping)!.name,period:fromDate});
      setProgress('');
    });
  }
  async function commit(){
    if(!importTarget||!review||!confirmed||!importTarget.canWrite||busy)return;
    await run('commit',async()=>{
      await importTarget.syncReconciliations?.();
      const now=await importTarget.readState();
      if(!eligibleBankAccounts(now,importTarget.context.userId).some(a=>a.id===review.link.atlasAccountId))
        throw new Error('A conta de destino foi removida; refaça a conferência.');
      const {remaining,linked}=await filterReconciledCandidates(localStorage,importTarget.context.userId,importTarget.reconciliationScope??'local',review.preview.candidates,now,review.link.atlasAccountId);
      if(linked){setReview(null);throw new Error('Conciliações alteradas. Refaça a conferência.');}
      const fresh=await classifyBankImportCandidates(remaining,now,review.link.atlasAccountId,importTarget.context.userId);
      const signature=(p:BankImportPreflight)=>JSON.stringify((p.possibleDuplicates??[]).map(x=>[x.candidate.externalKey,x.matches.map(m=>m.id).sort()]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
      if(signature(fresh)!==signature(review.preflight)||fresh.newCount!==review.preflight.newCount||fresh.existingInDestination!==review.preflight.existingInDestination||fresh.existingInOtherAccount!==review.preflight.existingInOtherAccount){setReview({...review,preflight:fresh});setDistinct([]);throw new Error('A base mudou desde a conferência. Revise novamente antes de importar.');}
      const count=await commitBankImportPreview(review.link,review.preview.candidates,{
        readPage:(id,after,from,continuation)=>controller.readBank('transactions',id,after,from,continuation),
        readState:importTarget.readState,execute:importTarget.execute,context:importTarget.context,
      },new Set(distinct));
      setDistinct([]);setReview(null);setConfirmed(false);
      setNotice(count
        ? count+' movimentação(ões) salva(s) na base local do NEXO Bank. Confira a aba Movimentações e o status da nuvem. Enquanto o envio estiver pausado, mantenha uma cópia de segurança.'
        : 'Nenhuma nova movimentação foi gravada. Todas as transações elegíveis já constam na base ou o registro não pôde ser realizado. Confira o histórico da conta.' );
    });
  }
  async function linkExisting(candidate:import('../application').BankImportCandidate,eventId:string){
    if(!importTarget?.canWrite||!review||busy)return;
    await run('commit',async()=>{
      await importTarget.syncReconciliations?.();
      const current=await importTarget.readState();
      if(!eligibleBankAccounts(current,importTarget.context.userId).some(a=>a.id===review.link.atlasAccountId))throw new Error('Conta de destino arquivada ou indisponível.');
      await reconcileExistingBankEvent(localStorage,importTarget.context.userId,importTarget.reconciliationScope??'local',candidate,review.link.atlasAccountId,eventId,current);
      setReview(null);setConfirmed(false);setDistinct([]);setNotice('Vínculo local registrado sem alterar o saldo. Refaça a conferência para importar os demais itens.');
      if(importTarget.syncReconciliations){try{const status=await importTarget.syncReconciliations();setNotice(status.pending?'Vínculo salvo. Envio à nuvem pendente.':'Vínculo confirmado na nuvem, sem alterar o saldo.');}catch{setNotice('Vínculo salvo localmente. A nuvem não confirmou o envio; confira antes de importar em outro dispositivo.');}}
    });
  }
  async function activateAutomatic(consent=autoConsent){
    if(!importTarget?.canWrite||!importTarget.canTransmit||!item||!selected||!mapping||!consent||busy)return;
    await run('commit',async()=>{
      const current=await importTarget.readState();
      if(!eligibleBankAccounts(current,importTarget.context.userId).some(a=>a.id===mapping))throw new Error('Selecione uma conta de caixa válida.');
      if(!accounts.some(a=>a.id===selected&&a.type==='BANK'&&a.currencyCode==='BRL'))throw new Error('Conta bancária inválida.');
      const owner=importTarget.context.userId,scope=importTarget.reconciliationScope??'local';
      setApprovedBankLink(localStorage,owner,scope,{itemId:item.id,pluggyAccountId:selected,atlasAccountId:mapping,activatedOn:importTarget.context.today(),strictDateCutoff:true},new Set(banks.map(b=>b.id)));
      setAutoLinks(readApprovedBankLinks(localStorage,owner,scope));setAutoConsent(false);window.dispatchEvent(new Event(bankImportChangedEvent));
      setNotice('Importação automática autorizada para os próximos dias. O saldo inicial e os lançamentos anteriores foram preservados.');
    });
  }
  function deactivateAutomatic(id:string){
    if(!importTarget||busy)return;
    try{const owner=importTarget.context.userId,scope=importTarget.reconciliationScope??'local';removeApprovedBankLink(localStorage,owner,scope,id);setAutoLinks(readApprovedBankLinks(localStorage,owner,scope));window.dispatchEvent(new Event(bankImportChangedEvent));setNotice('Importação automática desativada. O histórico permanece salvo.');}catch(e){setError(e instanceof Error?e.message:'Não foi possível desativar.');}
  }
  useEffect(()=>{if(mapping&&importTarget&&!importTarget.accounts.some(a=>a.id===mapping)){setMapping('');setReview(null);setConfirmed(false);setAutoConsent(false);}},[mapping,importTarget?.accounts]);
  const selectedBankAccount=accounts.find(a=>a.id===selected);
  if(phone){
    const view=(connect:import('react').ReactNode,care:import('react').ReactNode)=><PhoneBanks importTarget={importTarget} online={online} banks={banks} loading={connectionLoading} connectionError={connectionError} onRetry={()=>setConnectionCheck(n=>n+1)}
      item={item} accounts={accounts} selected={selected} transactions={transactions} autoLinks={importTarget?autoLinks:[]} mapping={mapping} fromDate={fromDate} review={review} confirmed={confirmed} distinct={distinct}
      busy={busy} progress={progress} error={error} notice={notice} probes={probes} probing={probing} connect={connect} care={care}
      onProbe={()=>void probeConnections()} onBank={chooseBank} onAccount={chooseAccount}
      onCloseBank={()=>{if(busy)return;invalidate();setItem(null);setAccounts([]);}}
      onCloseAccount={()=>{if(busy)return;invalidate();setSelected('');setTransactions([]);setMapping('');}}
      onCloseReview={()=>{if(busy)return;invalidate();}}
      onMapping={value=>{setMapping(value);invalidate();}} onFromDate={value=>{setFromDate(value);invalidate();}} onAnalyze={()=>void analyze()}
      onActivate={()=>{if(window.confirm('Autorizar a importação automática nesta conta? Entram as movimentações confirmadas a partir de amanhã, com o NEXO Bank aberto, online e com envio liberado. Confira antes o saldo atual. Possíveis repetidas ficam para você conferir.'))void activateAutomatic(true);}}
      onDeactivate={id=>{if(window.confirm('Desligar a importação automática desta conta? O histórico continua salvo.'))deactivateAutomatic(id);}}
      onConfirmed={setConfirmed} onDistinct={(key,value)=>{setConfirmed(false);setDistinct(old=>value?[...old,key]:old.filter(k=>k!==key));}}
      onLink={(candidate,eventId)=>void linkExisting(candidate,eventId)} onCommit={()=>void commit()}/>;
    return controller.canConnectBank&&controller.beginBankConnect&&controller.completeBankConnect?<BankConnectPanel online={online&&!!importTarget?.canTransmit} controller={controller as Required<Pick<BankReader,'beginBankConnect'|'completeBankConnect'>>&Pick<BankReader,'linkExistingBank'>} onConnected={()=>setConnectionCheck(n=>n+1)} phone={view}/>:view(null,null);
  }
  return <section className="sync-panel bank-import-workspace" aria-label="Importação bancária Pluggy">
    <div className="bank-import-heading"><div><p className="section-kicker">Integração bancária</p><h2>Bancos conectados</h2><p>Consulte, confira e importe movimentações com segurança. A consulta não altera seus lançamentos.</p></div><Landmark size={27} aria-hidden="true" /></div>
    <div className="bank-import-steps" aria-label="Etapas da importação">
      <span className={item?'is-done':''}>1. Banco</span><span className={selected?'is-done':''}>2. Conta</span><span className={review?'is-done':''}>3. Conferência</span><span>4. Importação</span>
    </div>
    {importTarget&&autoLinks.length>0?<section className="bank-import-match-review"><h3>Importação automática autorizada neste navegador</h3>{autoLinks.map(link=><div className="bank-import-match" key={link.pluggyAccountId}><strong>{banks.find(b=>b.id===link.itemId)?.name??'Conexão vinculada'} · {importTarget.accounts.find(a=>a.id===link.atlasAccountId)?.name??'Conta indisponível'}</strong><small>Somente movimentações após {link.activatedOn}</small><button type="button" className="button button--secondary" disabled={!!busy} onClick={()=>deactivateAutomatic(link.pluggyAccountId)}>Desativar importação automática</button></div>)}</section>:null}
    {controller.canConnectBank&&controller.beginBankConnect&&controller.completeBankConnect?<BankConnectPanel online={online&&!!importTarget?.canTransmit} controller={controller as Required<Pick<BankReader,'beginBankConnect'|'completeBankConnect'>>&Pick<BankReader,'linkExistingBank'>} onConnected={()=>setConnectionCheck(n=>n+1)}/>:null}
    <section className="bank-import-match-review" aria-label="Homologação bancária em leitura"><h3>Conferência das conexões</h3><p className="form-note">Verifica a situação de cada conexão autorizada e se a lista de contas responde. Não atualiza bancos, importa transações nem registra valores.</p><button type="button" className="button button--secondary" disabled={!online||!!busy||probing||connectionLoading||!!connectionError||!banks.length} onClick={()=>void probeConnections()}>Testar conexões em leitura</button>{probing?<p role="status">Verificando conexões…</p>:null}{probes.map((p,i)=><p key={i}><strong>{p.name}</strong> — {p.state==='consulted'?'Consulta respondida: '+p.accounts+' conta(s)':p.state==='authorization_required'?'Nova autorização necessária':'Consulta não confirmada'}</p>)}<p className="form-note">Uma consulta respondida não comprova importação, sincronização entre dispositivos ou autorização de atualização.</p></section>
    <h3>Escolha o banco</h3>
    {!online?<p>Entre online para consultar as conexões autorizadas.</p>:connectionLoading?<p role="status">Consultando conexões autorizadas…</p>:connectionError?<p role="alert">{connectionError} <button type="button" className="button button--secondary" disabled={!!busy} onClick={()=>setConnectionCheck(n=>n+1)}>Tentar novamente</button></p>:banks.length===0?<p>Nenhuma conexão retornada pelo gateway.</p>:null}
    <div className="bank-import-banks">{banks.map(bank=><button key={bank.id} type="button" className={'bank-import-bank'+(item?.id===bank.id?' is-selected':'')} disabled={!!busy} aria-pressed={item?.id===bank.id} onClick={()=>chooseBank(bank)}><BankInstitutionLogo imageUrl={bank.imageUrl} name={bank.name}/><span><strong>{bank.name}</strong><small>{bank.accountLabel?'Conta informada pelo banco · ':''}{item?.id===bank.id?'Conexão '+item.status:'Consultar conexão'}</small></span><ArrowRight size={17} aria-hidden="true"/></button>)}</div>
    {item?<div className="bank-import-section">
      <h3>Selecione uma conta bancária</h3>
      {accounts.length===0?<p>Nenhuma conta bancária BRL disponível para importação de caixa. Cartões são consultados em Cartões e faturas.</p>:<div className="bank-import-account-list">{accounts.map(a=><button key={a.id} type="button" disabled={!a.id||!!busy} className={'bank-import-account'+(selected===a.id?' is-selected':'')} onClick={()=>a.id&&chooseAccount(a.id)}><BankInstitutionLogo imageUrl={banks.find(b=>b.id===item.id)?.imageUrl} name={a.name||item.name}/><span><strong>{a.name||a.type||'Conta bancária'}</strong><small>Ver movimentações e selecionar conta</small></span>{selected===a.id?<CheckCircle2 size={18}/>:<ArrowRight size={17}/>}</button>)}</div>}
    </div>:null}
    {selected?<div className="bank-import-section">
      <div className="bank-import-section-heading"><h3>Extrato consultado</h3><span>Prévia em leitura</span></div>
      <p>{transactions.length} movimentação(ões) recebida(s) na primeira página. A importação completa consultará todas as páginas necessárias para o período.</p>
      <div className="bank-import-preview-table"><table><thead><tr><th>Data</th><th>Descrição</th><th>Valor</th></tr></thead><tbody>{transactions.slice(0,8).map((tx,i)=><tr key={tx.id??i}><td>{tx.date?.slice(0,10)||'—'}</td><td>{tx.description||'Sem descrição'}</td><td className={typeof tx.amount==='number'&&tx.amount<0?'bank-import-negative':''}>{typeof tx.amount==='number'?money(tx.amount):'—'}</td></tr>)}</tbody></table></div>
      {importTarget?<div className="bank-import-form">
        <h3>Preparar importação</h3>
        <p>Banco: <strong>{item?.name}</strong> · Origem: <strong>{selectedBankAccount?.name||'Conta selecionada'}</strong></p>
        <div className="bank-import-form-fields"><label>Conta de destino no NEXO Bank<NexoSelect variant="account" aria-label="Conta de destino no NEXO Bank" value={mapping} onChange={e=>{setMapping(e.target.value);invalidate();}}><option value="">Escolha uma conta ativa</option>{importTarget.accounts.map(a=><option data-nexo-kind={a.kind} key={a.id} value={a.id}>{a.name}</option>)}</NexoSelect></label>
          <NexoDateField label="Data inicial" value={fromDate} onChange={value=>{setFromDate(value);invalidate();}} max={importTarget.context.today()} ariaLabel="Data inicial da importação bancária"/></div>
        <p className="bank-import-caution"><AlertTriangle size={17} aria-hidden="true"/> Somente contas ativas aparecem como destino. Confira se o período não está incluído no saldo inicial da conta. O NEXO Bank separa possíveis duplicidades manuais para conferência; identificadores bancários já registrados não são importados novamente.</p>
        {importTarget.syncReconciliations?<section className="bank-import-match-review"><h4>Importação automática</h4><p className="form-note">Autorize somente após conferir o saldo atual. Serão importadas movimentações confirmadas a partir de amanhã, enquanto o NEXO Bank estiver aberto, com acesso online e envio liberado. Possíveis duplicidades ficam para conferência manual.</p><label className="bank-import-consent"><input type="checkbox" checked={autoConsent} disabled={!!busy||!mapping||!importTarget.canTransmit} onChange={e=>setAutoConsent(e.target.checked)}/> Autorizo a importação automática nesta conta</label><button type="button" className="button button--secondary" disabled={!!busy||!mapping||!autoConsent||!importTarget.canWrite||!importTarget.canTransmit} onClick={()=>void activateAutomatic()}>Ativar importação automática</button></section>:null}
        <button type="button" className="button button--secondary" disabled={!!busy||!mapping||!fromDate} onClick={()=>void analyze()}><RefreshCw size={16} aria-hidden="true"/> Conferir importação completa</button>
        {busy==='review'?<p role="status"><LoaderCircle size={16} className="bank-import-loading"/> {progress||'Consultando extrato completo…'}</p>:null}
        {review?<div className="bank-import-review" role="region" aria-label="Conferência da importação">
          <h3><CheckCircle2 size={19} aria-hidden="true"/> Extrato conferido</h3>
          <div className="bank-import-summary"><div><strong>{review.preview.pages}</strong><span>Páginas verificadas</span></div><div><strong>{review.preview.received}</strong><span>Movimentações consultadas</span></div><div><strong>{review.preflight.newCount}</strong><span>Novas para importar</span></div></div>
          <p>Destino: <strong>{review.accountName}</strong> · Desde: <strong>{review.period}</strong>. Isso ainda não registrou movimentações.</p>
          <p className="bank-import-preflight">Das {review.preview.candidates.length} movimentações elegíveis: <strong>{review.preflight.newCount} novas</strong>, {review.preflight.existingInDestination} já importadas nesta conta e {review.preflight.existingInOtherAccount} já importadas em outra conta.</p>
          {review.preflight.existingInOtherAccount>0?<p role="alert" className="bank-import-caution"><AlertTriangle size={17} aria-hidden="true"/> Algumas movimentações já estão vinculadas a {review.preflight.otherAccountNames.join(', ')}. O NEXO Bank não as duplicará nesta conta. Confira em Movimentações antes de qualquer ajuste.</p>:null}
          {review.linked>0?<p role="status">{review.linked} movimentação(ões) já conciliada(s).</p>:null}
          {review.preflight.possibleDuplicates?.length?<section className="bank-import-match-review"><h4>Possíveis duplicidades · {review.preflight.possibleDuplicates.length}</h4><p>Coincidências de data, valor e direção com lançamentos manuais ou importações anteriores, inclusive em outra conta. Não comprovam identidade. Importações antigas não são vinculadas automaticamente. Vínculos são enviados à nuvem apenas quando a sessão autoriza. Enquanto houver pendências, não importe o mesmo período em outro dispositivo sem conferir. Por segurança, ficam fora da importação até você confirmar que são movimentações distintas.</p>{review.preflight.possibleDuplicates.map(row=><div className="bank-import-match" key={row.candidate.externalKey}><strong>{row.candidate.description} · {money(Number(row.candidate.amountCents)/100)}</strong><small>{row.candidate.date} · Extrato bancário</small>{row.matches.map(match=><div key={match.id}><small>NEXO Bank: {match.description} · {match.date} · {match.accountName} · {match.source==='import'?'Importação anterior':match.status==='planned'?'Previsto':'Confirmado'}</small>{match.source==='manual'&&match.status==='confirmed'?<button type="button" className="button button--secondary" disabled={!!busy||!importTarget.canWrite} onClick={()=>{if(window.confirm('Confirmar que este lançamento e a movimentação bancária são a mesma operação? O saldo não será alterado.'))void linkExisting(row.candidate,match.id);}}>Vincular existente</button>:null}</div>)}<label className="bank-import-consent"><input type="checkbox" disabled={!!busy} checked={distinct.includes(row.candidate.externalKey)} onChange={e=>{setConfirmed(false);setDistinct(old=>e.target.checked?[...old,row.candidate.externalKey]:old.filter(k=>k!==row.candidate.externalKey));}}/> São movimentações diferentes; incluir na importação</label></div>)}</section>:null}
          {review.preflight.newCount===0&&distinct.length===0&&!review.preflight.possibleDuplicates?.length?<p role="status"><CheckCircle2 size={17} aria-hidden="true"/> Não há lançamentos novos neste extrato. Você pode conferir os registros já importados em Movimentações, na conta de destino e no período selecionado.</p>:null}
          <label className="bank-import-consent"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Conferi a conta, a data e o saldo inicial. Autorizo gravar essas movimentações na minha base local.</label>
          <button type="button" className="button button--primary" disabled={!confirmed||!importTarget.canWrite||!!busy||review.preflight.newCount+distinct.length===0} onClick={()=>void commit()}>{busy==='commit'?'Gravando…':'Importar '+(review.preflight.newCount+distinct.length)+' nova(s) movimentação(ões)'}</button>
          {!importTarget.canWrite?<p role="alert">A sessão precisa estar verificada e a base local associada para importar.</p>:importTarget.canTransmit===false?<p className="bank-import-caution"><AlertTriangle size={17} aria-hidden="true"/> O envio à nuvem está pausado. A importação será salva neste navegador como pendência de sincronização. Confira o saldo inicial e mantenha um backup; não importe o mesmo período em outro dispositivo até sincronizar.</p>:null}
        </div>:null}
      </div>:<p>Este ambiente permite apenas consulta. A importação exige uma base financeira associada.</p>}
    </div>:null}
    {busy==='bank'||busy==='account'?<p role="status">Consultando banco e movimentações…</p>:null}
    {notice?<p role="status" className="bank-import-success"><CheckCircle2 size={18}/>{notice}</p>:null}
    {error?<div role="alert" className="bank-import-error"><AlertTriangle size={19} aria-hidden="true"/><div><strong>Não foi possível concluir a operação</strong><p>{error}</p><p>Falhas na consulta não geram lançamentos. Se a gravação começou, os lançamentos já salvos são preservados e não serão duplicados por ID bancário.</p></div></div>:null}
  </section>;
}
