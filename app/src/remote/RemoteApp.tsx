import {useAutoBillLinks} from './use-auto-bill-links';
import {FactoryResetPanel} from './FactoryResetPanel';
import {pluggyMappingKey} from '../application/pluggy-mapping-key';
import {eligibleBankAccounts} from '../application/bank-destination';
import {validateBankConnections} from './bank-connections';
import {readAssetPositions,writeAssetPositionsSnapshot,validateAssetPositions,type AssetPosition} from '../domain/asset-positions';
import {readConfirmedBillPayments,writeConfirmedBillPaymentsSnapshot,validateConfirmedBillPayments,type ConfirmedBillPayment} from '../application/connected-bills';
import type {AuxiliarySnapshotAdapter} from '../application/auxiliary-snapshot';
import {useAuxiliarySnapshotSync} from '../ui/use-auxiliary-sync';
import {bankImportChangedEvent,readApprovedBankLinks,runApprovedBankImports} from './approved-bank-imports';
import {syncBankReconciliations} from './bank-reconciliation';
import { RefreshCw, CheckCircle2, Cloud } from 'lucide-react';
import {OpeningScreen} from '../ui/OpeningScreen';
import {AccessShell,GoogleMark} from '../ui/AccessShell';
import {ConnectedCardsPanel} from './ConnectedCardsPanel';
import { PluggyReadPanel } from './PluggyReadPanel';
import { SyncRecoveryPanel } from '../ui/SyncRecoveryPanel';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { FinancialWorkspace } from '../App';
import {useLiabilitySync} from '../ui/use-liability-sync';
import {useBudgetSync} from '../ui/use-budget-sync';
import { useRemoteFinance } from '../ui/use-remote-finance';
import type { RemoteController } from './controller';
import { exportSyncBackup } from '../sync/export-backup';
import { formatBRL } from '../domain';
import type { PendingDelivery } from '../sync/local-sync-store';

export function RemoteApp({controller}:{controller:RemoteController}) {
  const snapshot=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  useEffect(()=>{
    const timer=setInterval(()=>controller.expireIfNeeded(),1000);
    let checking=false;
    const revalidate=()=>{
      const session=controller.getSnapshot().session;
      if(checking||controller.getSnapshot().loading||controller.getSnapshot().syncing||session.blocked||!session.userId||navigator.onLine===false||document.visibilityState!=='visible')return;
      if(session.onlineVerified&&session.canTransmit&&session.expiresAt-Date.now()>120_000)return;
      checking=true;
      void controller.verify(false).finally(()=>{checking=false;});
    };
    const renewalTimer=window.setInterval(revalidate,60_000);
    window.addEventListener('online',revalidate);
    document.addEventListener('visibilitychange',revalidate);
    const storage=(event:StorageEvent)=>{if(event.key===controller.policy.storageKey||event.key===null)controller.storageChanged();};
    window.addEventListener('storage',storage);
    return ()=>{clearInterval(timer);clearInterval(renewalTimer);window.removeEventListener('online',revalidate);document.removeEventListener('visibilitychange',revalidate);window.removeEventListener('storage',storage);};
  },[controller]);
  if(snapshot.loading)return <OpeningScreen message="Conferindo acesso seguro…"/>;
  if(snapshot.session.recoveryFrozen&&!snapshot.session.blocked)return <FactoryFreezeGate key={snapshot.session.userId+':'+(snapshot.session.stagedFactoryGeneration??'pending')} controller={controller}/>;
  if(!snapshot.session.canView)return <AccessGate key={snapshot.session.userId} controller={controller} />;
  return <RemoteWorkspace key={snapshot.session.userId} controller={controller} />;
}

function FactoryFreezeGate({controller}:{controller:RemoteController}){
  const {session,syncing}=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  const [confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[verified,setVerified]=useState(false),[failure,setFailure]=useState(false);
  const generation=session.stagedFactoryGeneration;
  const [bankReceipt,setBankReceipt]=useState<{verified:number;total:number}|null>(null),[bankError,setBankError]=useState('');
  const [activeController,setActiveController]=useState<RemoteController|null>(null);
  const [review,setReview]=useState<{epoch:number;generation:string;state:'reserved'|'unavailable'}|null>(null);
  const [reviewAttempt,setReviewAttempt]=useState(0);
  const reviewed=review?.epoch===session.epoch&&review?.generation===generation?review.state:null;
  useEffect(()=>()=>activeController?.dispose(),[activeController]);
  useEffect(()=>{setConfirmed(false);setVerified(false);setFailure(false);},[session.epoch,generation]);
  useEffect(()=>{
    if(activeController||busy||!generation)return;
    let cancelled=false;
    setReview(null);
    const record=(state:'reserved'|'unavailable')=>{if(!cancelled)setReview({epoch:session.epoch,generation,state});};
    if(!session.onlineVerified){record('unavailable');return;}
    void (async()=>{
      try{
        const status=await controller.inspectFactoryWorkspace();
        if(cancelled)return;
        if(status==='reserved'){record('reserved');return;}
        const child=await controller.openFactoryWorkspace();
        if(cancelled){child?.dispose();return;}
        if(child)setActiveController(child);else record('unavailable');
      }catch{record('unavailable');}
    })();
    return()=>{cancelled=true;};
  },[controller,session.epoch,session.onlineVerified,generation,busy,activeController,reviewAttempt]);
  async function initialize(){setBusy(true);setFailure(false);try{await controller.initializeFactoryEmpty();setVerified(true);}catch{setFailure(true);}finally{setBusy(false);}}
  async function disconnect(){if(busy||!window.confirm('Desconectar as conexões bancárias antigas? Os bancos e seus saldos reais não serão alterados. Esta etapa é necessária para zerar o NEXO Bank.'))return;setBusy(true);setBankError('');try{setBankReceipt(await controller.disconnectFactoryBanks());}catch(e){setBankError(e instanceof Error?e.message:'Desconexão não confirmada.');}finally{setBusy(false);}}
  if(activeController)return <RemoteApp controller={activeController}/>;
  if(generation&&reviewed!=='reserved'&&!busy){
    if(reviewed!=='unavailable')return <OpeningScreen message="Conferindo sua base financeira ativa…"/>;
    return <AccessShell><h2>Não foi possível abrir sua base</h2><p role="alert">A liberação não foi confirmada. Nenhuma restauração será iniciada. Confira a conexão e tente novamente.</p><button className="button button--primary" disabled={syncing} onClick={()=>{void controller.verify(false).finally(()=>setReviewAttempt(n=>n+1));}}>Conferir acesso novamente</button><button className="button button--ghost" onClick={()=>void controller.logout()}>Sair e bloquear acesso local</button></AccessShell>;
  }
  return <AccessShell><h2>{generation?'Nova geração reservada':'Recuperação em preparação'}</h2>
    <p role="status">{session.message}</p>
    {generation?<><p>Inicie somente uma base vazia, sem importar cadastros ou cópias antigas. A base de trabalho continua suspensa até a liberação do protocolo.</p>
      <label><input type="checkbox" checked={confirmed} disabled={busy||!session.onlineVerified} onChange={e=>setConfirmed(e.target.checked)}/>Confirmo a associação vazia da nova geração.</label>
      <button className="button button--primary" disabled={busy||syncing||!session.onlineVerified||!confirmed} onClick={()=>void initialize()}>Iniciar uma base vazia</button>
      {verified?<p role="status">Recibo, cópia financeira e checkpoint auxiliar vazio conferidos em namespaces separados. A geração ainda não foi ativada.</p>:null}
      {failure?<p role="alert">Não foi possível confirmar a geração vazia. Nenhuma base ativa foi substituída. Confira a sessão e tente novamente.</p>:null}</>:null}
    {!generation?<section className="association-panel" aria-label="Desconexão bancária para restauração"><p>Desconecte as conexões antigas para impedir que os dados anteriores retornem. O sistema não modifica os saldos dos seus bancos.</p><button className="button button--primary" disabled={busy||syncing||!session.onlineVerified} onClick={()=>void disconnect()}>{busy?'Verificando desconexão…':'Desconectar bancos para zerar'}</button>{bankReceipt?<p role="status">{bankReceipt.verified} de {bankReceipt.total} conexões revogadas e verificadas. Aguardando liberação da base vazia.</p>:null}{bankError?<p role="alert">{bankError}</p>:null}</section>:null}
    <p>A base local anterior permanece preservada e não pode ser sincronizada durante esta etapa.</p>
    <button className="button button--secondary" disabled={busy||syncing} onClick={()=>void controller.verify(false)}>Conferir liberação no servidor</button>
    <button className="button button--ghost" disabled={busy} onClick={()=>void controller.logout()}>Sair e bloquear acesso local</button>
  </AccessShell>;
}
function AccessGate({controller}:{controller:RemoteController}) {
  const snapshot=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  const [preview,setPreview]=useState<Awaited<ReturnType<RemoteController['previewLocalSource']>>>();
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [redirecting,setRedirecting]=useState(false);
  const [loginTimedOut,setLoginTimedOut]=useState(false);
  const loginAttempt=useRef(false);
  useEffect(()=>{if(!redirecting)return;const timer=window.setTimeout(()=>{loginAttempt.current=false;setRedirecting(false);setLoginTimedOut(true);},10000);return()=>window.clearTimeout(timer);},[redirecting]);
  async function enterGoogle(){if(loginAttempt.current)return;loginAttempt.current=true;setRedirecting(true);setLoginTimedOut(false);setFailure('');try{await controller.login();if(controller.getSnapshot().notice){loginAttempt.current=false;setRedirecting(false);}}catch{loginAttempt.current=false;setRedirecting(false);setFailure('Não foi possível abrir o Google. Tente novamente.');}}
  const [failure,setFailure]=useState('');
  const [dark]=useState(()=>localStorage.getItem('atlas-financeiro:theme:v2')!=='light');
  const canAssociate=snapshot.session.onlineVerified&&snapshot.session.canTransmit;
  const [association,setAssociation]=useState<{store:typeof snapshot.store;epoch:number;revision:number;binding:string;pending:number;conflicts:number;cursor:string;receipts:number}|null>(null);
  const [associationError,setAssociationError]=useState(false);
  const [associationCheck,setAssociationCheck]=useState(0);
  useEffect(()=>{setConfirmed(false);setPreview(undefined);},[snapshot.session.epoch,snapshot.store]);
  useEffect(()=>{
    let active=true;setAssociation(null);setAssociationError(false);
    const store=snapshot.store,epoch=snapshot.session.epoch,revision=snapshot.dataRevision;
    if(!store||!snapshot.session.onlineVerified||snapshot.syncing)return;
    const current=()=>{const s=controller.getSnapshot();return active&&s.store===store&&s.session.epoch===epoch&&s.session.onlineVerified&&s.dataRevision===revision&&!s.syncing;};
    void store.read().then(state=>{if(current())setAssociation({store,epoch,revision,binding:state.meta.binding,pending:state.pending.filter(r=>r.status==='pending').length,conflicts:state.pending.filter(r=>r.status==='conflict'||r.status==='blocked').length,cursor:state.meta.cursor,receipts:state.receipts.length});}).catch(()=>{if(current())setAssociationError(true);});
    return()=>{active=false;};
  },[controller,snapshot.store,snapshot.session.epoch,snapshot.session.onlineVerified,snapshot.dataRevision,snapshot.syncing,associationCheck]);
  const checked=association&&association.store===snapshot.store&&association.epoch===snapshot.session.epoch&&association.revision===snapshot.dataRevision&&!snapshot.syncing?association:null;
  const newAssociation=checked?.binding==='unbound';
  async function run(action:()=>Promise<unknown>) {
    setBusy(true);setFailure('');
    try {await action();}catch{setFailure('Não foi possível concluir. Os dados e a origem foram preservados. Confira a sessão e tente novamente.');}
    finally {setAssociationCheck(n=>n+1);setBusy(false);}
  }
  return <div data-theme={dark?'dark':'light'}><AccessShell>
    <p role="status">{snapshot.session.message}</p>{redirecting?<p role="status" className="atlas-login-progress">Abrindo acesso Google…</p>:null}{!redirecting&&!loginTimedOut&&snapshot.notice?<p role="status">{snapshot.notice}</p>:null}{loginTimedOut?<p role="alert">O Google demorou a responder. Tente novamente. Seus dados permanecem preservados.</p>:null}
    {failure?<p role="alert">{failure}</p>:null}
    {!snapshot.session.onlineVerified?<button className="button button--primary" disabled={busy||redirecting} aria-busy={redirecting} onClick={()=>void enterGoogle()}><GoogleMark/>{redirecting?"Abrindo Google…":loginTimedOut?"Tentar novamente":"Entrar com Google"}</button>:null}
    {snapshot.session.onlineVerified?<button className="button button--ghost" disabled={busy} onClick={()=>void controller.logout()}>Sair e bloquear acesso local</button>:null}
    {snapshot.session.onlineVerified&&!snapshot.session.canTransmit&&(newAssociation||checked?.binding==='join')?<section className="association-panel"><p>O servidor ainda não liberou gravações financeiras. Nenhum envio será executado.</p><label><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>Conferi a conta Google e autorizo receber minha base existente.</label><button className="button button--primary" disabled={busy||!confirmed} onClick={()=>void run(()=>controller.joinExisting())}>Receber minha base já associada</button><button className="text-button" disabled={busy} onClick={()=>void run(async()=>{setPreview(await controller.previewLocalSource());})}>Conferir base local sem enviar</button>{preview?<p>Base local: {preview.accounts} contas, {preview.events} lançamentos e {preview.pending} operações pendentes. A origem permanece neste dispositivo.</p>:null}</section>:null}
    {snapshot.session.onlineVerified?<section className="association-panel" aria-label="Conferência da associação"><h2>Estado da associação</h2>{associationError?<p role="alert">Não foi possível conferir a cópia local. Nenhuma nova associação está liberada.</p>:!checked?<p role="status">Conferindo associação local…</p>:<><p>{({unbound:'Ainda não iniciada',bootstrap:'Cópia inicial aguardando confirmação',verifying_source:'Recibo recebido; origem ainda em conferência',join:'Recebendo base existente',active:'Associação local ativa'} as Record<string,string>)[checked.binding]??'Estado desconhecido'}</p><p>Revisão local {checked.cursor} · {checked.receipts} recibos · {checked.pending} pendências · {checked.conflicts} conflitos.</p>{!newAssociation&&canAssociate?<button type="button" className="button button--secondary" disabled={busy||snapshot.syncing} onClick={()=>void run(()=>controller.sync())}>Retomar associação pendente</button>:null}{checked.conflicts>0?<p role="alert">Preserve o backup I3; não inicie outra base.</p>:null}</>}<p className="form-note">A conferência local não comprova sincronização remota.</p></section>:null}
    {canAssociate&&newAssociation&&!controller.factoryBinding?<section className="association-panel" aria-label="Associação inicial">
      <h2>Escolha como começar neste navegador</h2><p>Confirme a conta Google antes de continuar. Dados de teste não devem ser usados como sua base pessoal.</p>
      <label><input type="checkbox" checked={confirmed} onChange={(event)=>setConfirmed(event.target.checked)} />Conferi a conta e autorizo somente a opção que escolher abaixo.</label>
      <button className="button button--secondary" disabled={busy||!confirmed} onClick={()=>void run(()=>controller.associateEmpty())}>Iniciar uma base vazia</button>
      <button className="button button--secondary" disabled={busy||!confirmed} onClick={()=>void run(()=>controller.joinExisting())}>Receber minha base já associada</button>
      <button className="text-button" disabled={busy} onClick={()=>void run(async()=>{setPreview(await controller.previewLocalSource());})}>Conferir base local I2 para associação</button>
      {preview?<div><p>{preview.accounts} contas, {preview.events} lançamentos e {preview.pending} operações locais. A origem será preservada. Feche abas antigas de I2 antes de copiar.</p><button className="button button--secondary" disabled={busy||!confirmed} onClick={()=>void run(()=>controller.associateLocal(preview.digest))}>Confirmar cópia da base conferida</button></div>:null}
    </section>:null}
    {!controller.factoryBinding?<details className="atlas-access-recovery" open={snapshot.session.onlineVerified||undefined}><summary>Opções de acesso e recuperação</summary>{snapshot.session.onlineVerified ? <SyncRecoveryPanel userId={snapshot.session.userId} serverId={controller.serverId} onRecover={json => controller.recoverBackup(json)} disabled={busy || snapshot.syncing} /> : null}<p><a className="text-button" href={`${import.meta.env.BASE_URL}?local=1`}>Abrir cópia local (sem migrar)</a></p><p className="warning-copy">Sair bloqueia a visualização neste perfil sem apagar pendências. Esta proteção local não é criptografia. O envio exige sessão verificada e liberação do servidor.</p></details>:null}
  </AccessShell></div>;
}

function RemoteWorkspace({controller}:{controller:RemoteController}) {
  const finance=useRemoteFinance(controller);
  const snapshot=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  const assetAdapter=useMemo<AuxiliarySnapshotAdapter<AssetPosition[]>>(()=>({
   empty:[],readLocal:()=>readAssetPositions(localStorage,finance.userId,controller.serverId),
   writeLocal:rows=>{writeAssetPositionsSnapshot(localStorage,finance.userId,controller.serverId,rows);window.dispatchEvent(new Event('atlas:asset-positions-changed'));},
   validate:validateAssetPositions,identity:row=>row.id,
  }),[finance.userId,controller.serverId]);
  const paymentScope=controller.serverId+':'+finance.userId;
  const paymentAdapter=useMemo<AuxiliarySnapshotAdapter<ConfirmedBillPayment[]>>(()=>({
   empty:[],readLocal:()=>readConfirmedBillPayments(localStorage,paymentScope),
   writeLocal:rows=>{writeConfirmedBillPaymentsSnapshot(localStorage,paymentScope,rows);window.dispatchEvent(new Event('atlas:card-payment-links-changed'));},
   validate:validateConfirmedBillPayments,identity:row=>row.cardId+':'+row.paymentId,
  }),[paymentScope]);
  useAutoBillLinks(controller,snapshot.session.onlineVerified,paymentScope,finance.state);
  const assetSync=useAuxiliarySnapshotSync(controller,finance.userId,controller.serverId,'asset_positions',assetAdapter,'atlas:asset-positions-changed');
  const paymentSync=useAuxiliarySnapshotSync(controller,finance.userId,controller.serverId,'card_payment_links',paymentAdapter,'atlas:card-payment-links-changed');
  // Foreground-only synchronization. Never run while closed, offline, signed
  // out, or while server writes remain disabled. The engine is idempotent.
  const canRead=snapshot.session.onlineVerified;
  const canView=snapshot.session.canView;
  const [bankLinkStatus,setBankLinkStatus]=useState<{total:number;pending:number}|null>(null);
  const [bankLinkError,setBankLinkError]=useState(false);
  const bankPort=controller.bankReconciliationPort;
  const syncLinks=async()=>{
   if(!bankPort)throw new Error('Sincronização de vínculos indisponível.');
   const owner=finance.userId;
   const canReadLinks=()=>{const s=controller.getSnapshot().session;return s.userId===owner&&s.canView&&s.onlineVerified&&navigator.onLine!==false;};
   try{const status=await syncBankReconciliations(localStorage,owner,controller.serverId,bankPort,canReadLinks,()=>canReadLinks()&&controller.getSnapshot().session.canTransmit);setBankLinkStatus(status);setBankLinkError(false);return status;}catch(error){setBankLinkError(true);throw error;}
  };
  useEffect(()=>{
   if(!canView||!canRead||!bankPort)return;
   const run=()=>{if(document.visibilityState==='visible'&&navigator.onLine!==false)void syncLinks().catch(()=>{});};
   run();const timer=window.setInterval(run,60000);window.addEventListener('online',run);window.addEventListener('atlas:bank-reconciliation-restored',run);document.addEventListener('visibilitychange',run);
   return()=>{window.clearInterval(timer);window.removeEventListener('online',run);window.removeEventListener('atlas:bank-reconciliation-restored',run);document.removeEventListener('visibilitychange',run);};
  },[controller,canView,canRead,bankPort,finance.userId,snapshot.session.canTransmit]);
  const [automaticBankStatus,setAutomaticBankStatus]=useState('');
  const autoBankRunning=useRef(false);
  useEffect(()=>{
   if(!canView||!canRead||!bankPort||!snapshot.session.canTransmit)return;
   let active=true;
   const owner=finance.userId,scope=controller.serverId;
   const canRun=()=>{const s=controller.getSnapshot().session;return active&&s.userId===owner&&s.canView&&s.onlineVerified&&s.canTransmit&&navigator.onLine!==false&&document.visibilityState==='visible';};
   const run=async()=>{
    if(!canRun()||autoBankRunning.current)return;
    autoBankRunning.current=true;
    try{
     if(!readApprovedBankLinks(localStorage,owner,scope).length){if(active)setAutomaticBankStatus('');return;}
     const work=async()=>{
      if(!canRun())return;
      const result=await syncBankReconciliations(localStorage,owner,scope,bankPort,canRun,canRun);
      if(result.pending||!canRun())return;
      const allowed=new Set(validateBankConnections(await controller.readBank('connections')).map(b=>b.id));
      if(!canRun())return;
      const n=await runApprovedBankImports(localStorage,owner,scope,{readPage:(id,after,from,continuation)=>controller.readBank('transactions',id,after,from,continuation),readState:finance.readState,execute:finance.execute,context:finance.context},canRun,allowed);
      if(active)setAutomaticBankStatus(n?n+' movimentação(ões) importada(s) automaticamente.':'Consulta automática concluída; possíveis duplicidades exigem conferência.');
     };
     if(navigator.locks)await navigator.locks.request('atlas-bank-auto:'+scope+':'+owner,work);else await work();
    }catch{if(active)setAutomaticBankStatus('Importação automática pausada por segurança. Confira a conexão e os vínculos em Bancos.');}
    finally{autoBankRunning.current=false;}
   };
   const trigger=()=>void run();trigger();const timer=window.setInterval(trigger,10*60*1000);window.addEventListener('online',trigger);window.addEventListener(bankImportChangedEvent,trigger);document.addEventListener('visibilitychange',trigger);
   return()=>{active=false;window.clearInterval(timer);window.removeEventListener('online',trigger);window.removeEventListener(bankImportChangedEvent,trigger);document.removeEventListener('visibilitychange',trigger);};
  },[controller,canView,canRead,bankPort,snapshot.session.canTransmit,finance.userId,finance.readState,finance.execute,finance.context]);
  const liabilitySync=useLiabilitySync(controller,snapshot.session.userId,snapshot.session.onlineVerified,snapshot.session.canTransmit);
  const budgetSync=useBudgetSync(controller,snapshot.session.userId,snapshot.session.onlineVerified,snapshot.session.canTransmit);
  useEffect(()=>{
    if(!canView||!canRead)return;
    const sync=()=>{if(document.visibilityState==='visible'&&navigator.onLine!==false)void controller.sync();};
    sync();
    let hintTimer:number|undefined;
    const stopHints=controller.watchRevisions(()=>{
      if(hintTimer!==undefined)return;
      hintTimer=window.setTimeout(()=>{hintTimer=undefined;sync();},250);
    });
    const timer=window.setInterval(sync,10_000);
    const focus=()=>sync();
    window.addEventListener('online',focus);
    window.addEventListener('focus',focus);
    document.addEventListener('visibilitychange',focus);
    return()=>{stopHints();if(hintTimer!==undefined)window.clearTimeout(hintTimer);window.clearInterval(timer);window.removeEventListener('online',focus);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};
  },[controller,canView,canRead,snapshot.session.userId,snapshot.session.epoch]);
  async function exportJson() {
    const current=controller.getSnapshot();const store=current.store;
    if(!current.session.canView||!store)throw new Error('Entre novamente antes de exportar.');
    const json=await exportSyncBackup(store,controller.serverId);
    if(!controller.getSnapshot().session.canView||controller.getSnapshot().session.userId!==store.userId)throw new Error('A sessão mudou.');
    return json;
  }
  // Include association/bootstrap deliveries in the cloud badge and manual sync action.
  // These are intentionally absent from the financial outbox projection.
  const [pendingInStore, setPendingInStore] = useState(0);
  useEffect(() => {
    let active = true;
    if (!snapshot.store) { setPendingInStore(0); return; }
    void snapshot.store.read().then((data) => {
      if (active) setPendingInStore(data.pending.filter((row) => row.status === 'pending').length);
    }).catch(() => { /* The financial workspace reports storage errors separately. */ });
    return () => { active = false; };
  }, [snapshot.store, snapshot.dataRevision, snapshot.syncing]);
  const pendingCount = Math.max(finance.state.outbox.length, pendingInStore);
  const [networkOnline,setNetworkOnline]=useState(()=>navigator.onLine!==false);
  useEffect(()=>{
    const update=()=>setNetworkOnline(navigator.onLine!==false);
    window.addEventListener('online',update);window.addEventListener('offline',update);
    return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
  },[]);
  const cloudStatus = !snapshot.session.onlineVerified ? 'Acesso offline'
    : !networkOnline ? 'Sem conexão'
    : snapshot.syncing ? 'Sincronizando'
    : !snapshot.session.canTransmit ? 'Recebimento ativo · envio pausado'
    : pendingCount > 0 ? 'Alterações pendentes' : snapshot.syncConfirmed ? 'Sincronizado' : 'Aguardando confirmação';
  const cloudTone = !networkOnline || !snapshot.session.onlineVerified || !snapshot.session.canTransmit ? 'offline'
    : snapshot.syncing || pendingCount > 0 || !snapshot.syncConfirmed ? 'pending' : 'synced';
  const cloudControls = <section className="cloud-control-card" aria-label="Sincronização">
    <div className="cloud-control-heading"><span className="cloud-control-mark" aria-hidden="true">{cloudTone==='synced'?<CheckCircle2 size={26}/>:<Cloud size={26}/>}</span><div className="data-sync-copy"><div className="cloud-control-state" data-status={cloudTone}><span className="cloud-control-dot" aria-hidden="true"/><strong>{cloudStatus}</strong></div><p>Cópia local ativa · {pendingCount} {pendingCount===1?'operação pendente':'operações pendentes'}</p><p className="cloud-control-description" role="status">{snapshot.notice || snapshot.session.message}</p></div>
    <button type="button" className="icon-button data-sync-refresh" aria-label="Atualizar status da nuvem" title="Atualizar status da nuvem" disabled={!snapshot.session.onlineVerified||snapshot.syncing} onClick={()=>void controller.sync()}><RefreshCw size={19}/></button></div>
    <div className="cloud-control-actions">
      {pendingCount > 0 ? <button className="button button--secondary" disabled={!snapshot.session.canTransmit || snapshot.syncing} onClick={() => void controller.sync()}>{snapshot.syncing && snapshot.session.canTransmit ? 'Conferindo envio…' : 'Sincronizar agora'}</button> : null}
      {snapshot.session.onlineVerified && !snapshot.session.canTransmit ? <button className="button button--secondary" disabled={snapshot.syncing} onClick={() => void controller.sync()}>{snapshot.syncing ? 'Recebendo dados…' : 'Receber dados da nuvem'}</button> : null}
      {snapshot.session.onlineVerified && !snapshot.session.canTransmit ? <button className="text-button" disabled={snapshot.syncing} onClick={()=>void controller.verify(false)}>Verificar autorização de envio</button> : null}
      {!snapshot.session.onlineVerified ? <button className="text-button" onClick={() => void controller.login()}>Entrar novamente</button> : null}
    </div>
    {budgetSync?.snapshot?.pending.length?<p className="form-note">Orçamentos: {budgetSync.snapshot.pending.length} alterações pendentes. Confira em Planejamento.</p>:null}
    {automaticBankStatus?<p className="form-note" role="status">{automaticBankStatus}</p>:null}
    {bankLinkStatus?<p className="form-note">Conciliação bancária: {bankLinkStatus.total} vínculo(s) · {bankLinkStatus.pending} pendente(s) na nuvem.</p>:null}
    {bankLinkError?<p className="form-note" role="status">Não foi possível confirmar os vínculos bancários na nuvem. Os registros locais foram preservados.</p>:null}
    <Conflicts controller={controller} />
  </section>;
  return <FinancialWorkspace {...(controller.pushPort?{pushPort:controller.pushPort}:{})} cloudSign={{tone:cloudTone,label:cloudStatus}} finance={finance} {...(controller.factoryBinding?{seedConfiguration:(raw:string)=>controller.applyInitialConfiguration(raw)}:{})} {...(bankPort?{readCleanupProtection:async()=>{const rows=await bankPort.read();const key='atlas:bank-reconciliation:v1:'+controller.serverId+':'+finance.userId;const local=JSON.parse(localStorage.getItem(key)??'[]') as {eventId:string;accountId:string}[];const mappings=JSON.parse(localStorage.getItem(pluggyMappingKey(finance.userId,controller.serverId))??'{}') as Record<string,{atlasAccountId:string}>;return {eventIds:[...rows,...local].map(r=>r.eventId),accountIds:[...rows,...local].map(r=>r.accountId).concat(Object.values(mappings).map(r=>r.atlasAccountId))};}}:{})} {...(controller.planningCloud?{planningCloud:controller.planningCloud}:{})} {...(assetSync?{assetSync}:{})} syncing={snapshot.syncing} integration entityManagementEnabled={snapshot.session.onlineVerified&&snapshot.session.canTransmit&&snapshot.session.serverSchemaVersion===4} serverId={controller.serverId} exportJson={exportJson} importJson={json=>controller.importBackupOperations(json)} connectedDebtPanel={<ConnectedCardsPanel debtOnly controller={controller} online={snapshot.session.onlineVerified} scope={controller.serverId+':'+finance.userId}/>} connectedCardsPanel={<ConnectedCardsPanel financialData={finance.state} controller={controller} online={snapshot.session.onlineVerified} scope={controller.serverId+':'+finance.userId} {...(paymentSync?{paymentSync}:{})}/>} bankPanel={<PluggyReadPanel online={snapshot.session.onlineVerified} controller={controller} importTarget={{reconciliationScope:controller.serverId,...(bankPort?{syncReconciliations:syncLinks}:{}),accounts:eligibleBankAccounts(finance.state,finance.userId),readState:finance.readState,execute:finance.execute,context:finance.context,canWrite:snapshot.session.canWriteLocal && snapshot.session.onlineVerified,canTransmit:snapshot.session.canTransmit}}/>} {...(budgetSync?{budgetSync}:{})} {...(liabilitySync?{liabilitySync}:{})} sessionControls={cloudControls} factoryResetPanel={!controller.factoryBinding?<FactoryResetPanel controller={controller} owner={finance.userId} disabled={!snapshot.session.onlineVerified||!snapshot.session.canTransmit} {...(budgetSync?{budget:budgetSync.exportBackup}:{})}/>:null} sessionManagement={<><p>{snapshot.session.onlineVerified?"Sessão Google verificada.":"Sessão offline; seus dados locais permanecem preservados."}</p><button className="button button--secondary" onClick={()=>void controller.logout()}>Sair e bloquear</button></>} />;
}

function Conflicts({controller}:{controller:RemoteController}) {
  const snapshot=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  const [pending,setPending]=useState<PendingDelivery[]>([]);
  const [failure,setFailure]=useState('');
  useEffect(()=>{
    let active=true;
    snapshot.store?.read().then((state)=>{if(active)setPending(state.pending.filter((row)=>row.status==='conflict'||row.status==='blocked'));}).catch(()=>{if(active)setFailure('Não foi possível conferir os conflitos. Tente sincronizar novamente.');});
    return ()=>{active=false;};
  },[snapshot.store,snapshot.dataRevision]);
  if(!pending.length&&!failure)return null;
  return <div className="sync-conflicts"><h2>Alterações para conferir</h2><p>Um conflito fica fora dos saldos. Aceitar o estado recebido preserva a tentativa original na cópia I3; um novo lançamento exige outra decisão.</p>
    {failure?<p role="alert">{failure}</p>:null}
    {pending.map((row)=><details key={row.id}><summary>{row.status==='blocked'?'Alteração aguardando dependência':'Conflito preservado'} · {row.envelope.kind}</summary>
      <p>Operação: {row.id}</p><ConflictDetails delivery={row} />
      {row.status==='conflict'?<button className="text-button" onClick={()=>{
        if(window.confirm('Aceitar o estado recebido e manter esta tentativa apenas no histórico de conflitos?'))void controller.acceptRemoteConflict(row.id).catch(()=>setFailure('Não foi possível registrar a decisão. O conflito foi preservado.'));
      }}>Aceitar estado recebido e guardar tentativa</button>:null}
    </details>)}
  </div>;
}

function ConflictDetails({delivery}:{delivery:PendingDelivery}) {
  if(delivery.envelope.kind==='bootstrap')return <p>Carga inicial pendente de conferência. A origem foi preservada.</p>;
  const payload=delivery.envelope.operation.payload;
  const events=(payload.events??[]) as {id:string;description:string;amountCents:string;competenceDate:string}[];
  return <ul>{events.map((event)=><li key={event.id}>{event.description} · {formatBRL(BigInt(event.amountCents))} · {event.competenceDate}</li>)}</ul>;
}
