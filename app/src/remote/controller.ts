import {buildCleanSeed} from '../application/clean-seed';
import {inspectCleanInitialization} from '../application/clean-initialization';
import {readPlanning,setPlanningCloudEnabled,syncPlanningCloud,planningScope} from '../planning/store';
import {emptyPlan} from '../planning/model';
import {samePlanContent} from '../planning/cloud-model';
import {collectBackupPackage} from '../application/complete-backup';
import {exportSyncBackup} from '../sync/export-backup';
import {validateResetBackup,type ResetIntentEvidence} from './factory-reset-intent';
import type {AuxiliarySnapshotModule,AuxiliarySnapshotPort} from '../application/auxiliary-snapshot';
import type {BankReconciliationPort} from './bank-reconciliation';
import type {PushPort} from '../push/reminders';
import type {LiabilityPort} from '../application/liability-store';
import type { BudgetPort } from '../application/budget-port';
import type { LocalCommand } from '../application';
import { SessionPolicy, type SessionView } from '../auth/session-policy';
import type { AuthPort,FactoryGenerationBinding } from '../auth/supabase-adapter';
import type { AuthReturn } from '../auth/callback';
import { SyncEngine, SyncFailure, type SyncResult, type SyncTransport } from '../sync/engine';
import { LocalSyncStore, validateSyncBackup } from '../sync/local-sync-store';
import { commandEnvelope, isI3SchemaCompatible, prepareBootstrap,envelopeData, type BootstrapEnvelope, type SyncEnvelope } from '../sync/protocol';
import { canonicalLocalState } from '../backup/validate-i2-backup';
import { jsonDigest } from '../sync/protocol';
import type { LocalFinancialState } from '../domain';
import type { PlanningCloudPort } from '../planning/cloud-model';
import {prepareFactoryEmptyCheckpoint} from './factory-empty-checkpoint';
import {verifyFactoryAuxiliaryCheckpoint,factoryAuxiliaryScope} from './factory-auxiliary-checkpoint';

export interface SourcePort {read():Promise<{ownerId:string;state:LocalFinancialState}>}
export interface RemoteSnapshot {session:SessionView;loading:boolean;dataRevision:number;notice:string;syncing:boolean;syncConfirmed:boolean;store:LocalSyncStore|undefined}

export class RemoteController {
  readonly policy:SessionPolicy;
  readonly planningCloud:PlanningCloudPort|undefined;
  #snapshot:RemoteSnapshot;
  #listeners=new Set<()=>void>();
  #store:LocalSyncStore|undefined;
  #engine:SyncEngine|undefined;
  #initialize:Promise<void>|undefined;
  #verification:Promise<void>|undefined;
  #generation=0;
  #localMutation=0;
  // Last state reported to subscribers, not the state at the start of a poll:
  // another tab may already have committed changes before this round.
  #publishedProjection:string|undefined;
  #syncing:Promise<SyncResult>|undefined;
  #disposed=false;
  #handlingCallback=false;
  #recovering=false;
  #bankReads=new Map<string,Promise<unknown>>();
  readonly #unsubscribeAuth:()=>void;
  constructor(readonly serverId:string,private readonly auth:AuthPort,private readonly transport:SyncTransport,private readonly storage:Storage,private readonly source:SourcePort,private readonly deviceNamespace='default',private readonly now=()=>Date.now(),private readonly autoReceiveExisting=false,readonly factoryBinding?:FactoryGenerationBinding) {
    this.policy=new SessionPolicy(serverId,storage,now);
    // Planejamento pessoal usa RPCs próprias e nunca altera o livro-caixa ou o gate financeiro.
    if(auth.readPlanning&&auth.writePlanning){
      this.planningCloud={
        read:async()=>{
          const identity=await this.requirePlanningIdentity();
          const result=await auth.readPlanning!();
          const current=this.policy.snapshot;
          if(this.#disposed||current.epoch!==identity.epoch||current.userId!==identity.userId||!current.onlineVerified||!current.canView||current.recoveryFrozen||current.blocked)
            throw new Error('A sessão mudou durante a leitura do Planejamento.');
          return result;
        },
        write:async(expectedRevision,document)=>{
          const identity=await this.requirePlanningIdentity(document.ownerId);
          const result=await auth.writePlanning!(expectedRevision,document);
          const current=this.policy.snapshot;
          if(this.#disposed||current.epoch!==identity.epoch||current.userId!==identity.userId||!current.onlineVerified||!current.canView||current.recoveryFrozen||current.blocked)
            throw new Error('A sessão mudou durante o envio do Planejamento. Preserve a cópia local.');
          return result;
        }
      };
    }
    this.#snapshot={session:this.policy.snapshot,loading:true,dataRevision:0,notice:'',syncing:false,syncConfirmed:false,store:undefined};
    this.#unsubscribeAuth=auth.onChange((userId)=>{
      if(this.#disposed||this.#handlingCallback||this.policy.snapshot.blocked)return;
      this.#generation++;
      // SDK events invalidate transmission immediately; they never authenticate by themselves.
      try {
        if(userId&&this.policy.snapshot.userId&&userId!==this.policy.snapshot.userId)this.policy.lock();
        else this.policy.expire();
      } catch { /* Persistence errors still leave the in-memory policy locked. */ }
      this.publish({});
      if(!this.policy.snapshot.blocked)void this.verify(false);
    });
  }
  /** Do not reject a valid foreground request just because the SDK is rechecking
   * the same associated session. No RPC runs before verification completes. */
  private async requirePlanningIdentity(expectedOwner?:string):Promise<SessionView>{
    const previous=this.policy.snapshot,store=this.#store;
    const denied=()=>new Error('Confirme sua sessão antes de sincronizar o Planejamento. Os dados locais foram preservados.');
    if(this.#disposed||previous.blocked||previous.recoveryFrozen||!previous.canView||!previous.userId||(expectedOwner!==undefined&&previous.userId!==expectedOwner))throw denied();
    if(this.#verification)await this.#verification;
    else if(!previous.onlineVerified)await this.verify(false);
    const current=this.policy.snapshot;
    if(this.#disposed||current.blocked||current.recoveryFrozen||!current.canView||!current.onlineVerified||current.userId!==previous.userId||store!==this.#store)throw denied();
    return current;
  }
  getSnapshot=()=>this.#snapshot;
  subscribe=(listener:()=>void)=>{this.#listeners.add(listener);return()=>{this.#listeners.delete(listener);};};
  start(authReturn:AuthReturn={kind:'none'}):Promise<void> {
    if(this.#initialize) return this.#initialize;
    this.#initialize=(async()=>{
      try {
        if(authReturn.kind==='error') {this.policy.lock();this.publish({notice:'O retorno do Google não pôde ser validado. Entre novamente.'});return;}
        if(authReturn.kind==='code') {this.#handlingCallback=true;try{await this.auth.callback(authReturn.code);await this.verify(true);}finally{this.#handlingCallback=false;}}
        else await this.verify(false);
        if(this.autoReceiveExisting)await this.receiveExistingOnAccess();
      } catch {this.policy.expire();this.publish({notice:'Não foi possível confirmar o login. Seus registros locais foram preservados.'});}
      finally {await this.openStore();this.publish({loading:false});}
    })();return this.#initialize;
  }
  private async receiveExistingOnAccess():Promise<void> {
    const session=this.policy.snapshot,store=this.#store;
    if(!session.onlineVerified||session.blocked||session.recoveryFrozen||session.canView||!store||!this.#engine)return;
    const current=()=>this.policy.snapshot.onlineVerified&&this.policy.snapshot.epoch===session.epoch&&this.#store===store;
    try{
      const state=await store.read();
      if(!current()||state.pending.length||!['unbound','join'].includes(state.meta.binding))return;
      // Probe the authenticated owner's existing feed before changing local binding.
      // A zero revision is not an existing base. No bootstrap or write is issued.
      const page=await this.transport.pull(state.meta.cursor,null);
      if(!current()||page.through==='0')return;
      await store.prepareJoin();
      if(!current())return;
      const result=await this.#engine.run(true);
      if(!current())return;
      const received=await store.read();
      if(!current())return;
      if(received.meta.binding==='active'&&result==='synced'){
        this.policy.markAssociated(session.userId);
        this.publish({dataRevision:this.#snapshot.dataRevision+1,notice:'Base existente recebida com segurança.'});
      }else this.publish({notice:'Não foi possível concluir a leitura da base existente. Confira as opções de recuperação.'});
    }catch{if(current())this.publish({notice:'Não foi possível conferir a base existente. Nenhum envio foi realizado.'});}
  }
  async login() {this.publish({notice:''});try {await this.auth.login();}catch{this.publish({notice:'Não foi possível abrir o Google. Confira a conexão e tente novamente.'});}}
  async verify(interactive=false):Promise<void> {
    const generation=++this.#generation;
    this.policy.expire();this.publish({});
    const run=(async()=>{
      try {
        // A durable explicit logout cannot be undone by a cached SDK token/event.
        if(!interactive&&this.policy.snapshot.blocked) return;
        const identity=await this.auth.verify();
        if(generation!==this.#generation) return;
        if(this.factoryBinding&&(identity.userId!==this.factoryBinding.owner||identity.activeFactoryGeneration!==this.factoryBinding.generation||identity.recoveryFrozen!==false||identity.stagedFactoryGeneration!=null))throw new SyncFailure('access_denied','FACTORY_GENERATION_INVALID');
        this.policy.verify(identity.userId,identity.expiresAt,identity.writesEnabled,interactive,identity.financialSchemaVersion??2,identity.recoveryFrozen,identity.stagedFactoryGeneration);
        await this.openStore();
        const store=this.#store;
        const state=await store?.read();
        if(generation!==this.#generation||store!==this.#store)return;
        if(this.factoryBinding&&state?.meta.binding==='active'&&!state.receipts.some(r=>r.operationId===this.factoryBinding!.generation&&r.revision==='1'))throw new SyncFailure('access_denied','FACTORY_ANCHOR_INVALID');
        if(state?.meta.binding==='active'&&!this.policy.snapshot.recoveryFrozen) this.policy.markAssociated(identity.userId);
        this.publish({notice:this.policy.snapshot.recoveryFrozen?'Recuperação em preparação. Edições suspensas até nova conferência online.':identity.writesEnabled?'':'Login verificado. O envio remoto aguarda liberação.'});
      } catch(reason) {
        if(generation!==this.#generation) return;
        if(reason instanceof SyncFailure&&reason.reason==='access_denied') {try {this.policy.deny();}catch { /* Publish the closed policy even if storage fails. */ }}else this.policy.expire();
        this.publish({notice:reason instanceof SyncFailure&&reason.reason==='access_denied'?'Esta conta não tem acesso liberado.':'Entre novamente para sincronizar. Os dados locais continuam preservados.'});
      }
    })();
    this.#verification=run;try {await run;}finally {if(this.#verification===run)this.#verification=undefined;}
  }
  get bankReconciliationPort():BankReconciliationPort|undefined{return this.auth.readBankReconciliations&&this.auth.appendBankReconciliation?this.#bankReconciliationPort:undefined;}
  #bankReconciliationPort:BankReconciliationPort={
   read:async()=>{const s=this.policy.snapshot;if(!s.onlineVerified||!s.canView||s.recoveryFrozen||!this.auth.readBankReconciliations)throw new Error('Sessão não autorizada.');const result=await this.auth.readBankReconciliations();if(this.policy.snapshot.epoch!==s.epoch||!this.policy.snapshot.onlineVerified||!this.policy.snapshot.canView)throw new Error('A sessão mudou.');return result;},
   append:async(row)=>{const s=this.policy.snapshot;if(!s.onlineVerified||!s.canTransmit||!this.auth.appendBankReconciliation)throw new Error('Envio não autorizado.');const result=await this.auth.appendBankReconciliation(row);if(this.policy.snapshot.epoch!==s.epoch||!this.policy.snapshot.onlineVerified||!this.policy.snapshot.canView)throw new Error('A sessão mudou.');return result;}
  };
  /* só endereço de envio e datas; não passa pelo livro-caixa */
  get pushPort():PushPort|undefined{return this.auth.savePush&&this.auth.removePush?this.#pushPort:undefined;}
  #pushPort:PushPort={
   save:async(endpoint,dates)=>{const s=this.policy.snapshot;if(!s.onlineVerified||!s.canTransmit||!this.auth.savePush)throw new Error('Envio não autorizado.');await this.auth.savePush(endpoint,dates);},
   remove:async(endpoint)=>{if(!this.auth.removePush)return;await this.auth.removePush(endpoint);}
  };
  get liabilityPort():LiabilityPort|undefined{return this.auth.readLiabilities&&this.auth.appendLiabilities?this.#liabilityPort:undefined;}
  #liabilityPort:LiabilityPort={
   read:async()=>{const s=this.policy.snapshot;if(!s.onlineVerified||!s.canView||s.recoveryFrozen||!this.auth.readLiabilities)throw new Error('Sessão não autorizada.');const result=await this.auth.readLiabilities();if(this.policy.snapshot.epoch!==s.epoch||!this.policy.snapshot.onlineVerified||!this.policy.snapshot.canView)throw new Error('A sessão mudou.');return result;},
   append:async(history)=>{const s=this.policy.snapshot;if(!s.onlineVerified||!s.canTransmit||!this.auth.appendLiabilities)throw new Error('Envio não autorizado.');const result=await this.auth.appendLiabilities(history);if(this.policy.snapshot.epoch!==s.epoch||!this.policy.snapshot.onlineVerified||!this.policy.snapshot.canView)throw new Error('A sessão mudou.');return result;}
  };
  get budgetPort():BudgetPort|undefined {return this.auth.readBudgets&&this.auth.appendBudget?this.#budgetPort:undefined;}
  get auxiliarySnapshotPort():AuxiliarySnapshotPort|undefined{return this.auth.readAuxiliarySnapshot&&this.auth.appendAuxiliarySnapshot?this.#auxiliarySnapshotPort:undefined;}
  #auxiliarySnapshotPort:AuxiliarySnapshotPort={
   read:async(module:AuxiliarySnapshotModule)=>{
    const session=this.policy.snapshot;
    if(!session.onlineVerified||!session.canView||session.recoveryFrozen||!this.auth.readAuxiliarySnapshot)throw new Error('Sessão não autorizada para consultar snapshots auxiliares.');
    const result=await this.auth.readAuxiliarySnapshot(module);
    if(this.policy.snapshot.epoch!==session.epoch||!this.policy.snapshot.onlineVerified||!this.policy.snapshot.canView)throw new Error('A sessão mudou durante a consulta.');
    return result;
   },
   append:async(module,expectedRevision,operationId,payload)=>{
    const session=this.policy.snapshot;
    if(!session.onlineVerified||!session.canTransmit||!this.auth.appendAuxiliarySnapshot)throw new Error('Envio auxiliar não autorizado.');
    const result=await this.auth.appendAuxiliarySnapshot(module,expectedRevision,operationId,payload);
    if(this.policy.snapshot.epoch!==session.epoch||!this.policy.snapshot.onlineVerified||!this.policy.snapshot.canView)throw new Error('A sessão mudou durante o envio.');
    return result;
   }
  };
  #budgetPort:BudgetPort={
    read:async()=>{
      const session=this.policy.snapshot;
      if(!session.onlineVerified||!session.canView||session.recoveryFrozen||!this.auth.readBudgets)throw new Error('Entre novamente para consultar o orçamento na nuvem.');
      const result=await this.auth.readBudgets();
      if(this.policy.snapshot.epoch!==session.epoch||!this.policy.snapshot.onlineVerified)throw new Error('A sessão mudou durante a consulta.');
      return result;
    },
    append:async(change)=>{
      const session=this.policy.snapshot;
      if(!session.onlineVerified||!session.canTransmit||!this.auth.appendBudget)throw new Error('A sessão não autorizou a gravação do orçamento na nuvem.');
      const result=await this.auth.appendBudget(change);
      if(this.policy.snapshot.epoch!==session.epoch||!this.policy.snapshot.onlineVerified)throw new Error('A sessão mudou. Atualize o orçamento antes de tentar novamente.');
      return result;
    }
  };
  get canConnectBank(){return !!this.factoryBinding&&!!this.auth.beginBankConnect&&!!this.auth.completeBankConnect;}
  async linkExistingBank(){
    const s=this.policy.snapshot;
    if(!this.canConnectBank||!this.auth.linkExistingBank||!s.onlineVerified||!s.canTransmit||s.recoveryFrozen||this.#disposed)throw new Error('Entre com Google na geração ativa.');
    await this.auth.linkExistingBank();
    const n=this.policy.snapshot;if(this.#disposed||n.epoch!==s.epoch||n.userId!==s.userId||!n.onlineVerified||!n.canTransmit)throw new Error('A sessão mudou. Confira a lista de bancos.');
  }
  async beginBankConnect(){
    const s=this.policy.snapshot;
    if(!this.canConnectBank||!s.onlineVerified||!s.canTransmit||s.recoveryFrozen||this.#disposed)throw new Error('Entre com Google na geração ativa.');
    const result=await this.auth.beginBankConnect!();
    const n=this.policy.snapshot;if(this.#disposed||n.epoch!==s.epoch||n.userId!==s.userId||!n.onlineVerified||!n.canTransmit)throw new Error('A sessão mudou.');
    return result;
  }
  async completeBankConnect(attemptId:string,itemId:string){
    const s=this.policy.snapshot;
    if(!this.canConnectBank||!s.onlineVerified||!s.canTransmit||s.recoveryFrozen||this.#disposed)throw new Error('Entre com Google na geração ativa.');
    await this.auth.completeBankConnect!(attemptId,itemId);
    const n=this.policy.snapshot;if(this.#disposed||n.epoch!==s.epoch||n.userId!==s.userId||!n.onlineVerified||!n.canTransmit)throw new Error('A sessão mudou. Confira a lista de bancos.');
  }
  async readBills(accountId:string,page:number){return this.readBank('bills',accountId,String(page));}
  async readBank(resource:'connections'|'item'|'accounts'|'transactions'|'bills',id?:string,after?:string,dateFrom?:string,continuation?:string):Promise<unknown> {
    if(!this.policy.snapshot.onlineVerified||this.policy.snapshot.recoveryFrozen||!this.auth.readBank) throw new Error('A sessão bancária não está autorizada.');
    const initial=this.policy.snapshot;
    const key=JSON.stringify([initial.userId,initial.epoch,resource,id,after,dateFrom,continuation]);
    let pending=this.#bankReads.get(key);
    if(!pending){
      // Coalesce concurrent identical reads only. No persistent cache and no reuse
      // across owners or session epochs; retry and refresh remain live requests.
      pending=this.auth.readBank(resource,id,after,dateFrom,continuation);
      this.#bankReads.set(key,pending);
      const release=()=>{if(this.#bankReads.get(key)===pending)this.#bankReads.delete(key);};
      void pending.then(release,release);
    }
    const result=await pending;
    const current=this.policy.snapshot;
    if(initial.epoch!==current.epoch||initial.userId!==current.userId||!current.onlineVerified||this.#disposed) throw new Error('A sessão mudou durante a consulta.');
    return result;
  }
  async logout() {
    this.#generation++;
    try {this.policy.lock();}catch { /* Policy fails closed even when persistence fails. */ }
    this.publish({notice:'Acesso local bloqueado. As pendências foram preservadas.'});
    try {await this.auth.logout();}catch {this.publish({notice:'Acesso local bloqueado. A saída no servidor depende de conexão; suas pendências foram preservadas.'});}
  }
  storageChanged() {this.#generation++;this.policy.reloadFromStorage();this.publish({notice:'A sessão mudou em outra aba. Entre novamente para sincronizar.'});}
  expireIfNeeded() {if(this.policy.snapshot.expiresAt>0&&!this.policy.snapshot.onlineVerified){this.policy.expire();this.publish({});}}

  async previewLocalSource() {
    if(this.factoryBinding)throw new Error('A geração ativa não recebe origens anteriores.');
    if(!this.policy.snapshot.onlineVerified||this.policy.snapshot.recoveryFrozen||!this.#store)throw new Error('Entre com Google antes da conferência local. A recuperação suspende esta ação.');
    const epoch=this.policy.snapshot.epoch;const source=await this.source.read();
    const digest=await jsonDigest(JSON.parse(canonicalLocalState(source.state,source.ownerId)));
    if(epoch!==this.policy.snapshot.epoch)throw new Error('A sessão mudou durante a conferência.');
    return {ownerId:source.ownerId,accounts:source.state.accounts.length,events:source.state.events.length,pending:source.state.outbox.length,digest};
  }
  /** Only the reserved, frozen generation may be initialized; never changes the active store. */
  /** Open a distinct controller only after explicit server activation. Never retarget this legacy instance. */
  /** Classify the staged generation from the server before showing recovery UI.
   * A failed/mismatched check is NOT evidence that a reset is pending. */
  async inspectFactoryWorkspace():Promise<'active'|'reserved'>{
    const s=this.policy.snapshot,generation=s.stagedFactoryGeneration;
    if(this.factoryBinding||!s.onlineVerified||s.blocked||!s.recoveryFrozen||!generation||!this.auth.factoryGenerationStatus||this.#disposed)throw new Error('Geração não conferida.');
    const status=await this.auth.factoryGenerationStatus();
    const n=this.policy.snapshot;
    if(this.#disposed||!n.onlineVerified||n.blocked||!n.recoveryFrozen||n.userId!==s.userId||n.epoch!==s.epoch||n.stagedFactoryGeneration!==generation)throw new Error('A sessão mudou.');
    if(status.active){if(status.generation!==generation)throw new Error('Geração ativa divergente.');return 'active';}
    if(status.generation!==null&&status.generation!==generation)throw new Error('Geração reservada divergente.');
    return 'reserved';
  }
  async openFactoryWorkspace():Promise<RemoteController|null>{
    const s=this.policy.snapshot,generation=s.stagedFactoryGeneration;
    if(this.factoryBinding||!s.onlineVerified||s.blocked||!s.recoveryFrozen||!generation||!this.auth.factoryGenerationStatus||!this.auth.bindFactoryGeneration||this.#recovering||this.#syncing)return null;
    const current=()=>{const n=this.policy.snapshot;return !this.#disposed&&n.onlineVerified&&!n.blocked&&n.recoveryFrozen&&n.userId===s.userId&&n.stagedFactoryGeneration===generation&&n.epoch===s.epoch;};
    const status=await this.auth.factoryGenerationStatus();
    if(!current()||!status.active||status.generation!==generation)return null;
    const binding={owner:s.userId,generation};
    const scope=factoryAuxiliaryScope(this.serverId,generation);
    const adapter=this.auth.bindFactoryGeneration(binding);
    const transport:SyncTransport={apply:e=>adapter.transport.apply(e),pull:async(after,through)=>{
      const page=await adapter.transport.pull(after,through);
      if(after==='0'){
        const initial=page.batches[0]?.envelope;
        if(page.userId!==binding.owner||initial?.kind!=='bootstrap'||initial.operationId!==generation||initial.source.ownerId!==generation||initial.coveredOperations.length||Object.values(envelopeData(initial)).some(rows=>rows.length))throw new SyncFailure('access_denied','FACTORY_ANCHOR_INVALID');
      }
      return page;
    }};
    // Explicit logout locks both policy records, even if the network sign-out fails.
    const auth:AuthPort={...adapter.auth,logout:()=>this.logout()};
    const child=new RemoteController(scope,auth,transport,this.storage,{read:async()=>{throw new Error('Origem legada não disponível.');}},this.deviceNamespace,this.now,true,binding);
    try{
      await child.start();
      if(!current()||!child.getSnapshot().session.onlineVerified||child.getSnapshot().session.blocked||!child.getSnapshot().session.canView){child.dispose();return null;}
      return child;
    }catch(error){child.dispose();throw error;}
  }
  async disconnectFactoryBanks(){
    const s=this.policy.snapshot;
    if(this.factoryBinding||!s.onlineVerified||s.blocked||!s.recoveryFrozen||s.stagedFactoryGeneration||!this.auth.disconnectFactoryBanks)throw new Error('A restauração ainda não está preparada para desconectar bancos.');
    const receipt=await this.auth.disconnectFactoryBanks(s.userId);
    const current=this.policy.snapshot;
    if(this.#disposed||current.userId!==s.userId||!current.onlineVerified||!current.recoveryFrozen||current.stagedFactoryGeneration)throw new Error('A sessão mudou. Confira a situação antes de repetir.');
    return receipt;
  }
  async initializeFactoryEmpty() {
    const session=this.policy.snapshot;
    const generation=session.stagedFactoryGeneration;
    if(!session.onlineVerified||session.blocked||!session.recoveryFrozen||!generation||!this.auth.initializeFactoryEmpty||this.#recovering||this.#syncing)throw new Error('A geração vazia ainda não está autorizada.');
    const current=()=>{const s=this.policy.snapshot;return !this.#disposed&&s.onlineVerified&&!s.blocked&&s.recoveryFrozen&&s.stagedFactoryGeneration===generation&&s.userId===session.userId&&s.epoch===session.epoch;};
    this.#recovering=true;
    try{
      const receipt=await this.auth.initializeFactoryEmpty(generation);
      if(!current())throw new Error('A sessão mudou durante a inicialização.');
      const page=await this.transport.pull('0',null);
      if(!current())throw new Error('A sessão mudou durante a conferência.');
      const checkpoint=await prepareFactoryEmptyCheckpoint(session.userId,this.serverId,generation,receipt,page,current);
      if(!current())throw new Error('A sessão mudou durante a conferência.');
      const auxiliaries=await verifyFactoryAuxiliaryCheckpoint(session.userId,this.serverId,generation,typeof localStorage==='undefined'?undefined:localStorage,current);
      if(!current())throw new Error('A sessão mudou durante a conferência.');
      return {...checkpoint,auxiliaryScope:auxiliaries.scope};
    }finally{this.#recovering=false;}
  }
  async applyInitialConfiguration(raw:string):Promise<string>{
    if(!this.factoryBinding||!this.auth.seedInitial||!this.planningCloud||this.#recovering||!this.policy.snapshot.onlineVerified||!this.policy.snapshot.canTransmit)throw new Error('Entre na nova geração ativa para aplicar a configuração.');
    const preview=await inspectCleanInitialization(raw);
    const s=this.policy.snapshot,store=this.#store;
    if(!store||store.userId!==s.userId||s.userId!==this.factoryBinding.owner)throw new Error('A sessão mudou.');
    const current=()=>!this.#disposed&&this.#store===store&&this.policy.snapshot.epoch===s.epoch&&this.policy.snapshot.userId===s.userId&&this.policy.snapshot.onlineVerified&&this.policy.snapshot.canTransmit;
    await buildCleanSeed(raw,s.userId);
    if(!current()||await this.sync()!=='synced'||!current())throw new Error('Conclua a sincronização antes de configurar.');
    const scope=planningScope(this.serverId);
    if(!scope)throw new Error('Escopo da geração ausente.');
    const init=JSON.parse(raw).initialization as Record<string,unknown>;
    const seed=Object.fromEntries(['accounts','categories','goals','recurrences','draftRecurrences'].map(key=>[key,init[key]]));
    this.#recovering=true;
    try{
      const before=await store.read();
      if(!current()||before.meta.binding!=='active'||before.meta.cursor!=='1'||before.pending.some(p=>p.status!=='resolved')||Object.values(before.projection).some(rows=>Array.isArray(rows)&&rows.length))throw new Error('A configuração exige uma geração vazia, sem operações pendentes.');
      if(!samePlanContent(await readPlanning(s.userId,scope),emptyPlan(s.userId)))throw new Error('Já existe planejamento local. Nenhum cadastro foi alterado.');
      if(!current())throw new Error('A sessão mudou.');
      const reply=await this.auth.seedInitial(seed) as Record<string,unknown>;
      if(!reply||reply.accounts!==preview.accounts||reply.categories!==preview.categories||reply.goals!==preview.goals||reply.recurrences!==preview.activeRecurrences+preview.draftRecurrences||reply.events!==0||reply.revision!==String(1+preview.accounts+preview.categories))throw new Error('Resposta não confirmada. Atualize a base antes de tentar novamente.');
    }finally{this.#recovering=false;}
    if(!current()||await this.sync()!=='synced'||!current())return 'Configuração confirmada no servidor. Atualize a página para receber os cadastros. Não importe novamente.';
    try{
      await setPlanningCloudEnabled(s.userId,true,scope);
      await syncPlanningCloud(s.userId,this.planningCloud,scope);
      if(!current())return 'Configuração confirmada. Entre novamente para receber o planejamento.';
    }catch{return 'Cadastros e planejamento salvos no servidor. Na aba Planejamento, confira a sincronização com a nuvem. Não importe novamente.';}
    return 'Configuração aplicada: '+preview.accounts+' contas, '+preview.categories+' categorias, '+preview.goals+' metas e '+(preview.activeRecurrences+preview.draftRecurrences)+' recorrências. Nenhum lançamento criado. Os limites continuam provisórios até escolher o mês.';
  }
  private resetIntentSession(){
    const s=this.policy.snapshot,store=this.#store;
    if(this.factoryBinding||this.#disposed||!s.onlineVerified||!s.canView||!s.canTransmit||s.recoveryFrozen||!store||store.userId!==s.userId)throw new Error('Entre com a conta Google autorizada e confirme a sincronização.');
    return {s,store,current:()=>{const n=this.policy.snapshot;if(this.#disposed||n.epoch!==s.epoch||n.userId!==s.userId||!n.onlineVerified||!n.canTransmit||n.recoveryFrozen||this.#store!==store)throw new Error('A sessão mudou.');}};
  }
  async readResetIntent(){
    const {current}=this.resetIntentSession();
    if(!this.auth.readResetIntent)throw new Error('Serviço de solicitação indisponível.');
    const result=await this.auth.readResetIntent();current();return result;
  }
  async prepareResetBackup(budget?:()=>Promise<string>,progress:(message:string)=>void=()=>{}){
    progress('Conferindo sincronização financeira…');
    if(!this.#snapshot.syncConfirmed&&await this.sync()!=='synced')throw new Error('Conclua a sincronização financeira antes do backup.');
    const {s,store,current}=this.resetIntentSession();
    if(this.budgetPort&&!budget)throw new Error('A cópia dos orçamentos não está disponível.');
    progress('Reunindo os dados do backup…');
    const raw=await collectBackupPackage(this.storage,s.userId,this.serverId,()=>exportSyncBackup(store,this.serverId),budget);
    progress('Validando o conteúdo e a integridade…');
    const evidence=await validateResetBackup(raw,s.userId,this.serverId);
    current();
    const after=await store.read();current();
    if(after.meta.cursor!==evidence.revision||after.pending.some(p=>p.status!=='resolved'))throw new Error('A base mudou durante o backup. Gere outra cópia.');
    return {raw,evidence};
  }
  async requestResetIntent(evidence:ResetIntentEvidence,confirmation:string){
    const {s,store,current}=this.resetIntentSession();
    if(!this.auth.requestResetIntent)throw new Error('Serviço de solicitação indisponível.');
    const fresh=await this.auth.verify();current();
    if(fresh.userId!==s.userId||!fresh.writesEnabled||fresh.recoveryFrozen||fresh.stagedFactoryGeneration)throw new Error('Sessão não autorizada para solicitar restauração.');
    const local=await store.read();current();
    if(local.meta.cursor!==evidence.revision||local.pending.some(p=>p.status!=='resolved'))throw new Error('A base mudou. Gere e confira outro backup.');
    const result=await this.auth.requestResetIntent(evidence,confirmation);current();return result;
  }
  async cancelResetIntent(requestId:string){
    const {current}=this.resetIntentSession();
    if(!this.auth.cancelResetIntent)throw new Error('Serviço de solicitação indisponível.');
    const result=await this.auth.cancelResetIntent(requestId);current();return result;
  }
  async associateEmpty() {
    if(this.factoryBinding)throw new Error('A geração ativa recebe somente a base já associada.');
    this.requireOnline();
    const ownerId=crypto.randomUUID();const state:LocalFinancialState={accounts:[],categories:[],events:[],settlements:[],postings:[],outbox:[]};
    await this.prepareAndSend(state,ownerId,'empty');
  }
  async associateLocal(expectedDigest:string) {
    if(this.factoryBinding)throw new Error('A geração ativa não recebe origens anteriores.');
    this.requireOnline();const epoch=this.policy.snapshot.epoch;const source=await this.source.read();
    if(await jsonDigest(JSON.parse(canonicalLocalState(source.state,source.ownerId)))!==expectedDigest) throw new Error('A base local mudou. Faça uma nova conferência antes de associar.');
    if(epoch!==this.policy.snapshot.epoch)throw new Error('A sessão mudou durante a conferência.');
    await this.prepareAndSend(source.state,source.ownerId,'i2');
  }
  async joinExisting() {
    if(!this.policy.snapshot.onlineVerified||this.policy.snapshot.blocked||this.policy.snapshot.recoveryFrozen||!this.#store)throw new Error('Entre com a conta Google correta antes de receber a base.');
    await this.#store.prepareJoin();await this.sync();
  }
  /** Hints may only request the normal validated pull for this verified session. */
  watchRevisions(onHint:()=>void):()=>void {
    const initial=this.policy.snapshot;
    if(this.#disposed||!initial.canView||!initial.onlineVerified||initial.blocked||initial.recoveryFrozen||!initial.userId)return ()=>{};
    return this.transport.watchRevisions?.(initial.userId,()=>{
      const current=this.policy.snapshot;
      if(!this.#disposed&&current.canView&&current.onlineVerified&&!current.blocked&&current.userId===initial.userId&&current.epoch===initial.epoch)onHint();
    })??(()=>{});
  }
  async sync():Promise<SyncResult> {
    if(this.#recovering||this.policy.snapshot.recoveryFrozen) return 'retry_later';
    if(this.#syncing) return this.#syncing;
    this.#syncing=(async()=>{
      if(!this.policy.snapshot.onlineVerified||this.policy.snapshot.blocked||!this.#engine)return 'login_required';
      const readOnly=!this.policy.snapshot.canTransmit;
      const epoch=this.policy.snapshot.epoch;const store=this.#store!;
      this.publish({syncing:true,notice:'',syncConfirmed:false});
      try {
        // Each engine round deliberately transmits at most 50 operations.
        // After a bulk bank import, make bounded progress in this same foreground
        // action instead of reporting the remaining batch as an unexplained error.
        // Only repeat when a confirmed reduction in pending work is observed.
        let result:SyncResult='retry_later';
        for(let round=0;round<4;round++){
          const before=(await store.read()).pending.filter(row=>row.status==='pending').length;
          result=await this.#engine.run(readOnly);
          if(this.policy.snapshot.epoch!==epoch||store!==this.#store)return 'login_required';
          if(result!=='retry_later')break;
          const remaining=(await store.read()).pending.filter(row=>row.status==='pending').length;
          if(before===0||remaining===0||remaining>=before)break;
        }
        if(this.policy.snapshot.epoch!==epoch||store!==this.#store)return 'login_required';
        const state=await store.read();
        if(state.meta.binding==='verifying_source') {
          const receipt=state.receipts.find((row)=>row.operationId===state.meta.associationId);
          if(!receipt) throw new Error('Confirmação da associação ausente.');
          // Source metadata is persisted; a reload may resume without any in-memory proposal.
          const sourceOwner=state.meta.sourceOwnerId;
          let digest:string;
          if(state.meta.sourceMode==='empty'&&sourceOwner) digest=await jsonDigest(JSON.parse(canonicalLocalState({accounts:[],categories:[],events:[],settlements:[],postings:[],outbox:[]},sourceOwner)));
          else {const source=await this.source.read();if(source.ownerId!==sourceOwner) throw new Error('A origem ativa mudou.');digest=await jsonDigest(JSON.parse(canonicalLocalState(source.state,source.ownerId)));}
          if(!this.policy.snapshot.onlineVerified||this.policy.snapshot.epoch!==epoch) return 'login_required';
          await store.activateAssociation(digest);
        }
        const active=(await store.read()).meta.binding==='active';
        if(this.policy.snapshot.epoch!==epoch||store!==this.#store)return 'login_required';
        if(active&&this.policy.snapshot.onlineVerified)this.policy.markAssociated(store.userId);
        const mutation=this.#localMutation;
        const latestState=await store.read();
        if(this.policy.snapshot.epoch!==epoch||store!==this.#store||!this.policy.snapshot.onlineVerified)return 'login_required';
        if(result==='login_required')this.policy.expire();
        if(result==='access_denied')this.policy.deny();
        const incompatiblePending=latestState.pending.some((row)=>row.status==='pending'&&!isI3SchemaCompatible(row.envelope,this.policy.snapshot.serverSchemaVersion));
        const notice=incompatiblePending?'A cópia local contém recorrências ou conciliações ainda não suportadas pelo esquema remoto. A sincronização permanece pendente até uma migração versionada do servidor; não considere estes dados replicados. A cópia local e as pendências continuam preservadas.':result==='retry_later'&&this.#engine.lastFailureStage?syncStageMessage(this.#engine.lastFailureStage):syncMessage(result,latestState.meta.binding==='active');
        const version=syncProjectionVersion(latestState);
        const changed=version!==this.#publishedProjection;
        this.#publishedProjection=version;
        this.publish({...(changed?{dataRevision:this.#snapshot.dataRevision+1}:{}),notice,syncConfirmed:result==='synced'&&latestState.meta.binding==='active'&&!latestState.pending.some(row=>row.status!=='resolved')&&mutation===this.#localMutation});
        return result;
      } catch(reason) {this.#publishedProjection=undefined;this.publish({syncConfirmed:false,notice:safeAssociationFailureMessage(reason)});return 'retry_later';}
      finally {this.publish({syncing:false});}
    })().finally(()=>{this.#syncing=undefined;});return this.#syncing;
  }
  async enqueue(command:LocalCommand) {
    // A recovery must own the local dataset exclusively until its transaction settles.
    if(this.#recovering) throw new Error('Aguarde a recuperação da cópia antes de registrar.');
    if(!this.policy.snapshot.canWriteLocal||command.operation.userId!==this.policy.snapshot.userId||!this.#store) throw new Error('Entre com a conta correta antes de registrar.');
    const store=this.#store;const epoch=this.policy.snapshot.epoch;const state=await store.read();
    if(epoch!==this.policy.snapshot.epoch||!this.policy.snapshot.canWriteLocal) throw new Error('A sessão mudou. Seus dados anteriores foram preservados.');
    this.#localMutation++;this.publish({syncConfirmed:false});
    await store.enqueue(commandEnvelope(command.operation,state.meta.cursor));
    if(epoch===this.policy.snapshot.epoch){this.publish({dataRevision:this.#snapshot.dataRevision+1});if(this.policy.snapshot.canTransmit)void this.sync();}
  }
  async recoverBackup(json: string) {
    if(this.factoryBinding)throw new Error('Restauração integral da geração exige conferência de proveniência no servidor.');
    if (this.#syncing || this.#recovering) throw new Error('Aguarde a operação em andamento antes de recuperar.');
    const session = this.policy.snapshot; const store = this.#store;
    if (!session.onlineVerified || session.blocked || session.recoveryFrozen || !store || store.userId !== session.userId)
      throw new Error('Entre com a mesma conta Google antes de recuperar a cópia.');
    const authorized = () => { const current = this.policy.snapshot; return current.onlineVerified && !current.blocked && !current.recoveryFrozen
      && current.userId === store.userId && current.epoch === session.epoch && store === this.#store; };
    this.#localMutation++;this.publish({syncConfirmed:false});
    this.#recovering = true;
    try {
    // Coordinate recovery with foreground sync in other tabs of the same namespace.
    // Never restore while another tab may be transmitting the previous local state.
    if (typeof window !== 'undefined') {
      if (!navigator.locks) throw new Error('Este navegador não oferece a coordenação necessária para recuperar com segurança. Use um navegador compatível.');
      await navigator.locks.request(`atlas-financeiro:sync:${store.name}`, async () => {
        if (!authorized()) throw new Error('A sessão mudou antes da recuperação.');
        await store.recoverBackup(json, authorized);
      });
    } else {
      await store.recoverBackup(json, authorized);
    }
    if (!authorized()) throw new Error('A sessão mudou. Entre novamente; os dados recuperados foram preservados.');
    const state = await store.read();
    if (state.meta.binding === 'active') this.policy.markAssociated(store.userId);
    this.publish({dataRevision: this.#snapshot.dataRevision + 1,
      notice: 'Cópia recuperada localmente. Nenhuma operação foi enviada; confira os dados antes de sincronizar.'});
    } finally { this.#recovering = false; }
  }

  /** Import only additional operations from the same I3 history. Never overwrite receipts or replace a base. */
  async importBackupOperations(json: string): Promise<number> {
    if(this.factoryBinding)throw new Error('Importação de operações por arquivo suspensa na geração ativa.');
    if(this.#syncing || this.#recovering) throw new Error('Aguarde a sincronização terminar antes de importar.');
    const session=this.policy.snapshot;
    const store=this.#store;
    if(!session.onlineVerified || !session.canWriteLocal || !store || store.userId!==session.userId)
      throw new Error('Entre com a conta Google correta antes de importar.');
    const backup=await validateSyncBackup(json,store.userId,this.serverId);
    if(backup.pending.some(row=>row.status!=='pending'||row.envelope.kind==='bootstrap'))
      throw new Error('A importação aceita somente operações novas e pendentes. Conflitos e cargas iniciais exigem recuperação separada.');
    const current=await store.read();
    const operations:SyncEnvelope[]=backup.pending.map(row=>{
      if(row.envelope.kind==='bootstrap') throw new Error('Carga inicial não é importável.');
      const wire=row.envelope.operation;
      return commandEnvelope({id:wire.id,userId:wire.userId,kind:wire.kind,createdAt:wire.createdAt,
        payloadJson:JSON.stringify(wire.payload)},current.meta.cursor);
    });
    if(this.policy.snapshot.epoch!==session.epoch || !this.policy.snapshot.canWriteLocal) throw new Error('A sessão mudou. Nenhum dado foi importado.');
    // Do not auto-trigger a send from this method. The usual foreground sync may send later.
    this.#localMutation++;this.publish({syncConfirmed:false});
    const imported=await store.importPendingFromBackup(backup.confirmed,operations);
    this.publish({dataRevision:this.#snapshot.dataRevision+1,
      notice: imported ? `${imported} operações importadas localmente. A sincronização normal poderá enviá-las à nuvem.` : 'Nenhuma operação nova para importar.'});
    return imported;
  }

  async acceptRemoteConflict(id:string) {
    if(!this.policy.snapshot.canView||this.policy.snapshot.recoveryFrozen||!this.#store)throw new Error('Entre novamente antes de revisar conflitos.');
    this.#localMutation++;this.publish({syncConfirmed:false});
    await this.#store.resolveConflict(id);this.publish({dataRevision:this.#snapshot.dataRevision+1});
  }
  dispose() {this.#disposed=true;this.policy.expire();this.#generation++;this.#unsubscribeAuth();this.#bankReads.clear();this.#store?.close();this.#listeners.clear();}

  private requireOnline() {if(!this.policy.snapshot.onlineVerified||!this.policy.snapshot.canTransmit||!this.#store)throw new Error('Conclua o login e aguarde a liberação do envio antes de associar.');}
  private async prepareAndSend(state:LocalFinancialState,sourceOwner:string,mode:'empty'|'i2') {
    const store=this.#store!;const epoch=this.policy.snapshot.epoch;
    const envelope=await prepareBootstrap(state,sourceOwner,store.userId,crypto.randomUUID());
    if(epoch!==this.policy.snapshot.epoch) throw new Error('A sessão mudou durante a conferência.');
    await store.prepareAssociation(envelope,mode);
    await this.sync();
  }
  private async openStore() {
    const owner=this.policy.snapshot.userId;if(!owner)return;
    if(this.#store?.userId!==owner) {
      const previous=this.#store;this.#publishedProjection=undefined;this.#store=new LocalSyncStore(owner,this.serverId,this.deviceNamespace);
      this.#engine=new SyncEngine(this.#store,this.transport,()=>this.policy.snapshot);
      // Old handles are closed only after their pending IDB transaction can settle; namespaces remain on disk.
      previous?.close();
    }
    this.publish({});
  }
  private publish(patch:Partial<RemoteSnapshot>) {
    const session=this.policy.snapshot;
    if((patch.dataRevision!==undefined&&patch.syncConfirmed===undefined)||session.epoch!==this.#snapshot.session.epoch||this.#store!==this.#snapshot.store)this.#publishedProjection=undefined;
    const invalidated=session.epoch!==this.#snapshot.session.epoch||!session.onlineVerified||this.#store!==this.#snapshot.store||patch.dataRevision!==undefined;
    const syncConfirmed=session.onlineVerified&&(patch.syncConfirmed??(!invalidated&&this.#snapshot.syncConfirmed));
    this.#snapshot={...this.#snapshot,...patch,session,store:this.#store,syncConfirmed};
    for(const listener of this.#listeners)listener();
  }
}

function syncMessage(result:SyncResult,active:boolean):string {
  return result==='synced'||(result==='unassociated'&&active)?'Alterações confirmadas até a última revisão recebida.':{
    offline:'Sem conexão. Os registros locais e as pendências foram preservados.',login_required:'Entre novamente antes de sincronizar.',access_denied:'O acesso remoto foi bloqueado. Dados locais preservados.',quota:'O serviço atingiu um limite. As pendências foram preservadas; não ative plano pago.',retry_later:'Não foi possível confirmar tudo. Tente novamente mais tarde.',conflict:'Há alterações para revisar antes de continuar.',unassociated:'A associação inicial ainda não foi concluída.',synced:'',
  }[result];
}

function syncProjectionVersion(state:Awaited<ReturnType<LocalSyncStore['read']>>):string {
 return JSON.stringify([state.meta.cursor,state.meta.binding,state.receipts.length,state.pending.map(row=>[row.id,row.status,row.digest,row.error])]);
}
function syncStageMessage(stage:'read'|'validate'|'send'):string {
 return {read:'A consulta das revisões no servidor falhou. A base local e as pendências foram preservadas.',validate:'A conferência de uma revisão ou recibo não foi concluída. Confira a cópia local antes de continuar.',send:'O envio não pôde ser confirmado. A operação original foi preservada para retomada.'}[stage];
}
function safeAssociationFailureMessage(reason:unknown):string {
 if(reason instanceof Error){
  if(reason.message==='Confirmação da associação ausente.')return 'O recibo da associação ainda não foi confirmado. Não inicie outra base.';
  if(reason.message==='A origem ativa mudou.'||reason.message.startsWith('A origem mudou ou o recibo ainda não foi conferido.'))return 'A origem local não corresponde à cópia que iniciou a associação. Preserve as duas bases para conferência.';
 }
 return 'A sincronização precisa de conferência. Os registros, a origem e as pendências foram preservados.';
}
