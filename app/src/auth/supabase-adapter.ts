import {validateResetIntentStatus,type ResetIntentStatus,type ResetIntentEvidence} from '../remote/factory-reset-intent';
import {isFactoryGeneration} from './session-policy';
import {validateAuxiliarySnapshotResponse,type AuxiliarySnapshotModule,type AuxiliarySnapshot} from '../application/auxiliary-snapshot';
import {validateBankReconciliations,type BankReconciliation} from '../remote/bank-reconciliation';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { validateBudgetHistory, type BudgetRevision, type BudgetChange } from '../application/budget-port';
import {validateLiabilities,type LiabilityRecord} from '../domain/liabilities';
import { assertEntityId } from '../domain';
import { SyncFailure, type SyncTransport } from '../sync/engine';
import type { ChangePage, Receipt, SyncEnvelope } from '../sync/protocol';
import { assertEnvelope } from '../sync/protocol';
import {verifyPlanningCloudSnapshot,type PlanningCloudSnapshot,type PlanningCloudWriteResult} from '../planning/cloud-model';
import {validatePlan,type FinancialPlan} from '../planning/model';

export interface AuthIdentity { userId:string; expiresAt:number; writesEnabled:boolean; financialSchemaVersion?:number; recoveryFrozen?:boolean; stagedFactoryGeneration?:string|null; activeFactoryGeneration?:string }
export interface FactoryGenerationStatus {generation:string|null;active:boolean;writesEnabled:boolean}
export interface FactoryGenerationBinding {owner:string;generation:string}
export interface BankConnectSession {connectToken:string;attemptId:string;expiresAt:string;connectorIds:number[]}
export interface AuthPort {
  linkExistingBank?():Promise<void>;
  beginBankConnect?():Promise<BankConnectSession>;
  completeBankConnect?(attemptId:string,itemId:string):Promise<void>;
  seedInitial?(seed:unknown):Promise<unknown>;
  disconnectFactoryBanks?(owner:string):Promise<{disconnected:true;verified:number;total:number}>;
  readResetIntent?():Promise<ResetIntentStatus>;
  requestResetIntent?(evidence:ResetIntentEvidence,confirmation:string):Promise<ResetIntentStatus>;
  cancelResetIntent?(requestId:string):Promise<ResetIntentStatus>;
  factoryGenerationStatus?():Promise<FactoryGenerationStatus>;
  bindFactoryGeneration?(binding:FactoryGenerationBinding):{auth:AuthPort;transport:SyncTransport};
  verify():Promise<AuthIdentity>;
  initializeFactoryEmpty?(generation:string):Promise<Receipt>;
  readBankReconciliations?():Promise<BankReconciliation[]>;
  appendBankReconciliation?(row:BankReconciliation):Promise<BankReconciliation[]>;
  readLiabilities?():Promise<LiabilityRecord[]>;
  savePush?(endpoint:string,dates:string[]):Promise<void>;
  removePush?(endpoint:string):Promise<void>;
  appendLiabilities?(history:LiabilityRecord[]):Promise<LiabilityRecord[]>;
  readBudgets?():Promise<BudgetRevision[]>;
  appendBudget?(change:BudgetChange):Promise<BudgetRevision[]>;
  readAuxiliarySnapshot?(module:AuxiliarySnapshotModule):Promise<AuxiliarySnapshot|null>;
  appendAuxiliarySnapshot?(module:AuxiliarySnapshotModule,expectedRevision:string,operationId:string,payload:unknown):Promise<AuxiliarySnapshot>;
  readPlanning?():Promise<PlanningCloudSnapshot>;
  writePlanning?(expectedRevision:number,document:FinancialPlan):Promise<PlanningCloudWriteResult>;
  verifyBankLogin?():Promise<boolean>;
  login():Promise<void>;
  logout():Promise<void>;
  callback(code:string):Promise<void>;
  onChange(callback:(userId?:string)=>void):()=>void;
  readBank?(resource:'connections'|'item'|'accounts'|'transactions'|'balance'|'bills', id?:string, after?:string, dateFrom?:string, continuation?:string):Promise<unknown>;
  refreshBank?(itemId:string):Promise<{started:boolean;status?:string;lastUpdatedAt?:string|null}>;
}
export interface RemoteConfig { url:string; publishableKey:string; serverId:string }

export function readRemoteConfig(env:Record<string,unknown>):RemoteConfig|undefined {
  const mode=env.VITE_ATLAS_REMOTE_MODE;
  if(mode===undefined||mode===''||mode==='disabled') return undefined;
  if(mode!=='integration') throw new Error('Modo remoto não reconhecido; os dados não foram abertos.');
  const url=typeof env.VITE_SUPABASE_URL==='string'?env.VITE_SUPABASE_URL:'';
  const key=typeof env.VITE_SUPABASE_PUBLISHABLE_KEY==='string'?env.VITE_SUPABASE_PUBLISHABLE_KEY:'';
  const parsed=new URL(url);
  if(parsed.protocol!=='https:'||!/^[a-z0-9-]+\.supabase\.co$/.test(parsed.hostname)||parsed.pathname!=='/'||parsed.search||parsed.hash||parsed.username||parsed.password||parsed.port) throw new Error('URL Supabase inválida; use o endereço HTTPS do projeto aprovado.');
  if(!/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(key)) throw new Error('Use somente a chave publicável. Chaves secretas/administrativas são proibidas no aplicativo.');
  return {url:parsed.origin,publishableKey:key,serverId:parsed.hostname};
}

/** The production gateway belongs to the configured Supabase project, not the OAuth redirect origin.
 * Keep the legacy proxy only for isolated non-Pages development/staging. */
export function resolveBankGateway(config:RemoteConfig,runtimeOrigin:string):{endpoint:string;publishableKey?:string}{
  const project=new URL(config.url);
  if(project.origin!=='https://'+config.serverId||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(project.origin)||project.pathname!=='/'||project.search||project.hash||project.username||project.password||!/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(config.publishableKey))throw new Error('Configuração bancária inválida.');
  const isProduction=project.hostname==='zxancpaardzuqyyikwio.supabase.co';
  const onPages=new URL(runtimeOrigin).hostname.endsWith('.github.io');
  return isProduction||onPages?{endpoint:new URL('/functions/v1/atlas-pluggy',project).href,publishableKey:config.publishableKey}:{endpoint:'/api/pluggy'};
}
export function createSupabaseAdapter(config:RemoteConfig,origin:string,storage:Storage=localStorage,localMode=false,runtimeOrigin=origin) {
  const key=`atlas-financeiro:supabase:v1:${config.serverId}`;
  const sessionStorage={getItem:(name:string)=>storage.getItem(name),removeItem:(name:string)=>storage.removeItem(name),setItem:(name:string,value:string)=>{
    if(name===key) {
      const session=JSON.parse(value) as Record<string,unknown>;delete session.provider_token;delete session.provider_refresh_token;
      storage.setItem(name,JSON.stringify(session));
    } else storage.setItem(name,value);
  }};
  const client=createClient(config.url,config.publishableKey,{db:{schema:'api'},auth:{flowType:'pkce',detectSessionInUrl:false,persistSession:true,autoRefreshToken:true,storage:sessionStorage,storageKey:key},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store'})}});
  const gateway=resolveBankGateway(config,runtimeOrigin);
  // Only the isolated staging environment may opt in until server-side isolation and commit are homologated.
  const realtimeEnabled=config.serverId==='eiqsrredrboxxhxwibyy.supabase.co'&&import.meta.env.VITE_ATLAS_REALTIME==='1'&&!localMode;
  return adapterFromClient(client,origin,()=>{storage.removeItem(key);storage.removeItem(`${key}-code-verifier`);},gateway.endpoint,gateway.publishableKey,localMode,realtimeEnabled,'postgres_changes');
}

type ApiClient = SupabaseClient<any, 'public', 'api'>;
export function adapterFromClient(client:ApiClient,origin:string,clearLocalSession=()=>{},bankEndpoint='/api/pluggy',bankPublishableKey?:string,localMode=false,realtimeEnabled=false,realtimeMode:'broadcast'|'postgres_changes'='broadcast',binding?:FactoryGenerationBinding):{auth:AuthPort;transport:SyncTransport} {
  // Capture immutable values; never retarget existing legacy adapters or in-flight jobs.
  const generation=binding?.generation,boundOwner=binding?.owner;
  if(binding){assertEntityId(boundOwner);if(!isFactoryGeneration(generation))throw new Error('Geração inválida.');}
  const callback=new URL(new URL(origin).hostname.endsWith('.github.io')?import.meta.env.BASE_URL:'/auth/callback',origin);
  if(localMode)callback.searchParams.set('local','1');
  const callbackUrl=callback.href;
  const bankHeaders=(token:string):Record<string,string>=>({Authorization:'Bearer '+token,...(bankPublishableKey?{apikey:bankPublishableKey}:{})});
  const rpc=async<T>(name:string,args:Record<string,unknown>={})=>{
    const {data,error}=await client.schema('api').rpc(name,args);
    if(error) throw mapRemoteError(error);
    return data as T;
  };
  const requireBoundOwner=async()=>{
    if(!generation)return;
    const {data,error}=await client.auth.getSession();
    if(error||data.session?.user.id!==boundOwner)throw new SyncFailure('login_required','FACTORY_OWNER_CHANGED');
  };
  const generationRpcNames:Record<string,string>={
    i3_apply:'i4_apply',i3_pull:'i4_pull',
    planning_read:'i4_planning_read',planning_compare_swap:'i4_planning_compare_swap',
    liability_list_v2:'i4_liability_list',liability_append_v2:'i4_liability_append',
    budget_list:'i4_budget_list',budget_append:'i4_budget_append',
    bank_reconciliation_list:'i4_bank_reconciliation_list',bank_reconciliation_append:'i4_bank_reconciliation_append',
    auxiliary_snapshot_list:'i4_auxiliary_snapshot_list',auxiliary_snapshot_append:'i4_auxiliary_snapshot_append',
  };
  const workspaceRpc=async<T>(name:string,args:Record<string,unknown>={})=>{
    if(!generation)return rpc<T>(name,args);
    await requireBoundOwner();
    const endpoint=generationRpcNames[name];
    if(!endpoint)throw new Error('Endpoint não vinculado à geração.');
    return rpc<T>(endpoint,{...args,p_generation:generation});
  };
  const auth:AuthPort={
    async seedInitial(seed){
      if(!generation)throw new Error('A configuração inicial exige a nova geração ativa.');
      await requireBoundOwner();
      return rpc<unknown>('i4_seed_initial',{p_generation:generation,p_seed:seed,p_confirmation:'APLICAR CONFIGURACAO INICIAL'});
    },
    async readResetIntent(){if(generation)throw new Error('Nova restauração ainda indisponível.');return validateResetIntentStatus(await rpc<unknown>('factory_reset_intent_status'));},
    async requestResetIntent(evidence,confirmation){if(generation)throw new Error('Nova restauração ainda indisponível.');return validateResetIntentStatus(await rpc<unknown>('factory_reset_request_intent',{p_request_id:evidence.requestId,p_backup_digest:evidence.backupDigest,p_expected_revision:evidence.revision,p_confirmation:confirmation}));},
    async cancelResetIntent(requestId){if(generation)throw new Error('Nova restauração ainda indisponível.');return validateResetIntentStatus(await rpc<unknown>('factory_reset_cancel_intent',{p_request_id:requestId}));},
    async factoryGenerationStatus(){
      await requireBoundOwner();
      const result=await rpc<FactoryGenerationStatus>('i4_generation_status');
      if(!result||typeof result.active!=='boolean'||typeof result.writesEnabled!=='boolean'||
        (result.generation!==null&&!isFactoryGeneration(result.generation))||
        (result.active&&result.generation===null)||(result.writesEnabled&&!result.active)||
        (generation&&result.generation!==generation))throw new SyncFailure('access_denied','FACTORY_GENERATION_INVALID');
      return result;
    },
    bindFactoryGeneration(next){
      if(generation)throw new Error('Não é permitido alterar uma geração já vinculada.');
      return adapterFromClient(client,origin,clearLocalSession,bankEndpoint,bankPublishableKey,localMode,false,realtimeMode,next);
    },
    async initializeFactoryEmpty(generation){
      if(binding||!isFactoryGeneration(generation))throw new Error('Geração de restauração inválida.');
      return rpc<Receipt>('i4_initialize_empty',{p_generation:generation,p_confirmation:'INICIAR UMA BASE VAZIA'});
    },
    async readPlanning(){
      const {data,error}=await client.auth.getUser();
      if(error||!data.user)throw new SyncFailure('login_required','NO_SESSION');
      const response=await workspaceRpc<PlanningCloudSnapshot>('planning_read');
      verifyPlanningCloudSnapshot(data.user.id,response);
      return response;
    },
    async writePlanning(expectedRevision,document){
      const {data,error}=await client.auth.getUser();
      if(error||!data.user)throw new SyncFailure('login_required','NO_SESSION');
      validatePlan(document,data.user.id);
      if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw new Error('Revisão de planejamento inválida.');
      const response=await workspaceRpc<PlanningCloudWriteResult>('planning_compare_swap',{p_expected_revision:expectedRevision,p_document:document});
      if(typeof response.applied!=='boolean')throw new Error('Resposta de sincronização inválida.');
      verifyPlanningCloudSnapshot(data.user.id,response);
      return response;
    },
    async readBankReconciliations(){return validateBankReconciliations(await workspaceRpc<unknown>('bank_reconciliation_list'));},
    async appendBankReconciliation(row){return validateBankReconciliations(await workspaceRpc<unknown>('bank_reconciliation_append',{p_row:row}));},
    async savePush(endpoint,dates){await rpc('atlas_push_save',{p_endpoint:endpoint,p_dates:dates});},
    async removePush(endpoint){await rpc('atlas_push_remove',{p_endpoint:endpoint});},
    async readLiabilities(){return validateLiabilities(await workspaceRpc<unknown>('liability_list_v2'));},
    async appendLiabilities(history){return validateLiabilities(await workspaceRpc<unknown>('liability_append_v2',{p_history:validateLiabilities(history)}));},
    async readBudgets(){return validateBudgetHistory(await workspaceRpc<unknown>('budget_list'));},
    async appendBudget(change){return validateBudgetHistory(await workspaceRpc<unknown>('budget_append',{p_id:change.id,p_category_id:change.categoryId,p_month:change.month+'-01',p_limit_cents:change.limitCents,p_previous_id:change.previousId}));},
    async readAuxiliarySnapshot(module){const result=validateAuxiliarySnapshotResponse(await workspaceRpc<unknown>('auxiliary_snapshot_list',{p_module:module}));return result;},
    async appendAuxiliarySnapshot(module,expectedRevision,operationId,payload){const result=validateAuxiliarySnapshotResponse(await workspaceRpc<unknown>('auxiliary_snapshot_append',{p_module:module,p_expected_revision:expectedRevision,p_operation_id:operationId,p_payload:payload}));if(!result)throw new Error('A nuvem não confirmou o snapshot.');return result;},
    async verifyBankLogin() {
      const {data,error}=await client.auth.getUser();
      const isGoogle=!error && Boolean(data.user && !data.user.is_anonymous && data.user.identities?.some(identity=>identity.provider==='google'));
      if(!isGoogle)return false;
      const {data:session,error:sessionError}=await client.auth.getSession();
      if(sessionError || !session.session?.access_token||session.session.user.id!==data.user?.id)return false;
      try{
        await requireBoundOwner();
        const verified=await fetch(bankEndpoint+'?'+new URLSearchParams({resource:'session',...(generation?{generation}:{})}),{
          headers:bankHeaders(session.session.access_token),cache:'no-store',
        });
        return verified.ok;
      }catch{return false;}
    },
    async verify() {
      const {data,error}=await client.auth.getUser();
      if(error||!data.user) throw error?mapRemoteError(error):new SyncFailure('login_required','NO_SESSION');
      const user=data.user;
      assertEntityId(user.id);
      if(user.is_anonymous||!user.identities?.some((identity)=>identity.provider==='google')) throw new SyncFailure('access_denied','GOOGLE_IDENTITY_REQUIRED');
      const readiness=await rpc<{protocolVersion:number;financialWritesEnabled:boolean;financialSchemaVersion?:number;recoveryFrozen?:boolean;stagedFactoryGeneration?:string|null}>('i3_readiness');
      if(readiness.protocolVersion!==1||typeof readiness.financialWritesEnabled!=='boolean'||
         (readiness.financialSchemaVersion!==undefined&&!([2,3,4].includes(readiness.financialSchemaVersion)))||
         (readiness.recoveryFrozen!==undefined&&typeof readiness.recoveryFrozen!=='boolean')||
         (readiness.recoveryFrozen===true&&readiness.financialWritesEnabled)||
         (readiness.stagedFactoryGeneration!=null&&(!isFactoryGeneration(readiness.stagedFactoryGeneration)||readiness.recoveryFrozen!==true||readiness.financialWritesEnabled)))
        throw new SyncFailure('access_denied','UNSUPPORTED_SERVER');
      let activeStatus:FactoryGenerationStatus|undefined;
      if(generation){
        if(user.id!==boundOwner||readiness.stagedFactoryGeneration!==generation||readiness.recoveryFrozen!==true)throw new SyncFailure('access_denied','FACTORY_GENERATION_INVALID');
        activeStatus=await auth.factoryGenerationStatus!();
        if(!activeStatus.active||activeStatus.generation!==generation)throw new SyncFailure('access_denied','FACTORY_GENERATION_NOT_ACTIVE');
      }
      const session=await client.auth.getSession();
      if(session.error||!session.data.session||session.data.session.user.id!==user.id||!session.data.session.expires_at) throw new SyncFailure('login_required','SESSION_CHANGED');
      if(generation&&activeStatus)return {userId:user.id,expiresAt:session.data.session.expires_at*1000,writesEnabled:activeStatus.writesEnabled,financialSchemaVersion:readiness.financialSchemaVersion??2,recoveryFrozen:false,activeFactoryGeneration:generation};
      return {userId:user.id,expiresAt:session.data.session.expires_at*1000,writesEnabled:readiness.financialWritesEnabled,financialSchemaVersion:readiness.financialSchemaVersion??2,...(readiness.recoveryFrozen!==undefined?{recoveryFrozen:readiness.recoveryFrozen}:{}),...(readiness.stagedFactoryGeneration!==undefined?{stagedFactoryGeneration:readiness.stagedFactoryGeneration}:{})};
    },
    async login() {
      const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:callbackUrl,queryParams:{prompt:'select_account'}}});
      if(error) throw mapRemoteError(error);
    },
    async callback(code) { const {error}=await client.auth.exchangeCodeForSession(code);if(error) throw mapRemoteError(error); },
    async readBank(resource, id, after, dateFrom, continuation) {
      const session=await client.auth.getSession();
      const token=session.data.session?.access_token,owner=session.data.session?.user.id;
      if(session.error||!token||!owner) throw new SyncFailure('login_required','NO_SESSION');
      if(generation&&owner!==boundOwner)throw new SyncFailure('login_required','FACTORY_OWNER_CHANGED');
      const query=new URLSearchParams({resource,...(generation?{generation}:{})});
      if(resource==='item'&&id)query.set('itemId',id);
      if(resource==='accounts'&&id)query.set('itemId',id);
      if(resource==='transactions'&&id)query.set('accountId',id);
      if(resource==='transactions'&&after&&!continuation)query.set('after',after);
      if(resource==='transactions'&&continuation)query.set('next',continuation);
      if(resource==='transactions'&&dateFrom)query.set('dateFrom',dateFrom);
      if(resource==='balance'&&id)query.set('accountId',id);
      if(resource==='bills'&&id){query.set('accountId',id);if(after)query.set('after',after);}
      const request=async (accessToken:string)=>{try{return await fetch(bankEndpoint+'?'+query.toString(),{headers:bankHeaders(accessToken),cache:'no-store',signal:AbortSignal.timeout(20000)});}catch{throw new Error('Não foi possível alcançar o gateway bancário. Verifique a conexão e tente novamente.');}};
      let response=await request(token);
      // A GET is read-only. Retry once after token renewal, never as another user.
      if(response.status===401){
        const fresh=await client.auth.refreshSession();
        if(fresh.error||!fresh.data.session?.access_token||fresh.data.session.user.id!==owner)throw new Error('Sessão bancária expirada. Entre novamente com Google (HTTP 401).');
        response=await request(fresh.data.session.access_token);
      }
      if(!response.ok){
        let upstream: number|undefined,code:string|undefined;
        try{
          const body=await response.json() as {upstreamStatus?:number;code?:string};
          if(typeof body.upstreamStatus==='number')upstream=body.upstreamStatus;
          if(body.code==='BANK_CONFIG_INVALID')code=body.code;
        }catch{/* Error body may be unavailable. */}
        if(response.status===401)throw new Error('Sessão bancária expirada. Entre novamente com Google (HTTP 401).');
        if(response.status===404&&!upstream)throw new Error('Gateway bancário indisponível no servidor (HTTP 404).');
        if(response.status===503&&code==='BANK_CONFIG_INVALID')throw new Error('Configuração bancária incompleta no servidor. Confira os secrets da Pluggy (HTTP 503).');
        if(response.status===503)throw new Error('Serviço bancário temporariamente indisponível (HTTP 503). Tente novamente mais tarde.');
        if(response.status===403)throw new Error('A sessão Google não está autorizada a consultar os bancos (HTTP 403).');
        if(response.status===502 && upstream===403)throw new Error('A Pluggy recusou acesso à conexão (403). Confira se ela pertence ao mesmo aplicativo Pluggy.');
        if(response.status===502 && upstream===404)throw new Error('A conexão não foi encontrada na Pluggy (404).');
        if(response.status===502 && upstream===429)throw new Error('A Pluggy limitou consultas. Aguarde a próxima atualização (429).');
        throw new Error('Consulta bancária indisponível (HTTP '+response.status+(upstream?' / Pluggy '+upstream:'')+').');
      }
      return response.json();
    },
    async beginBankConnect(){
      if(!generation)throw new Error('A conexão exige a geração ativa.');
      await requireBoundOwner();
      const session=await client.auth.getSession();const token=session.data.session?.access_token;
      if(session.error||!token||session.data.session?.user.id!==boundOwner)throw new SyncFailure('login_required','FACTORY_OWNER_CHANGED');
      const query=new URLSearchParams({resource:'connect-start',generation});
      const response=await fetch(bankEndpoint+'?'+query,{method:'POST',headers:{...bankHeaders(token),'Content-Type':'application/json'},body:JSON.stringify({confirmation:'CONECTAR BANCO'}),cache:'no-store',signal:AbortSignal.timeout(60000)});
      if(!response.ok){
       let code:unknown;try{code=(await response.json() as {code?:unknown}).code;}catch{}
       if(code==='BANK_CONNECT_CONTEXT')throw new Error('A geração atual não autorizou o consentimento bancário (HTTP 403).');
       if(code==='BANK_CONNECT_REGISTRY')throw new Error('O servidor não conseguiu registrar a sessão de consentimento (HTTP '+response.status+').');
       if(code==='BANK_CONNECT_RATE_LIMIT')throw new Error('Aguarde um minuto antes de iniciar outra sessão de consentimento.');
       if(code==='BANK_CONNECT_NO_ELIGIBLE')throw new Error('Nenhum conector MeuPluggy ou Open Finance está habilitado nesta aplicação. Confira Customização → Conectores no Dashboard da Pluggy.');
       if(code==='BANK_CONNECT_CONNECTORS')throw new Error('A Pluggy não retornou uma lista válida de instituições. Nenhum vínculo foi criado.');
       if(code==='BANK_CONNECT_PROVIDER_AUTH')throw new Error('O servidor não conseguiu autenticar a aplicação na Pluggy. Nenhum vínculo foi criado.');
       if(code==='BANK_CONNECT_TOKEN')throw new Error('A Pluggy não emitiu o token de consentimento (HTTP '+response.status+'). Nenhum vínculo foi criado.');
       throw new Error('Não foi possível iniciar o consentimento (HTTP '+response.status+'). O vínculo não foi criado.');
      }
      const data=await response.json() as BankConnectSession;
      if(typeof data.connectToken!=='string'||!data.connectToken||typeof data.attemptId!=='string'||!/^[-0-9a-f]{36}$/i.test(data.attemptId)||typeof data.expiresAt!=='string'||!(Date.parse(data.expiresAt)>Date.now())||!Array.isArray(data.connectorIds)||!data.connectorIds.length||data.connectorIds.length>1000||data.connectorIds.some(id=>!Number.isSafeInteger(id)||id<=0))throw new Error('Sessão de consentimento inválida.');
      return data;
    },
    async linkExistingBank(){
      if(!generation)throw new Error('O vínculo exige a geração ativa.');
      await requireBoundOwner();
      const session=await client.auth.getSession();const token=session.data.session?.access_token;
      if(session.error||!token||session.data.session?.user.id!==boundOwner)throw new SyncFailure('login_required','FACTORY_OWNER_CHANGED');
      const query=new URLSearchParams({resource:'connect-existing',generation});
      const response=await fetch(bankEndpoint+'?'+query,{method:'POST',headers:{...bankHeaders(token),'Content-Type':'application/json'},body:JSON.stringify({confirmation:'VINCULAR CONEXAO EXISTENTE'}),cache:'no-store',signal:AbortSignal.timeout(40000)});
      if(response.status===404)throw new Error('Não há solicitação de vínculo pendente. Confira a lista de bancos.');
      if(!response.ok)throw new Error('Não foi possível conferir o vínculo na Pluggy (HTTP '+response.status+'). Nenhum novo item foi criado.');
      const data=await response.json() as {connected?:unknown;itemId?:unknown};
      if(data.connected!==true||typeof data.itemId!=='string')throw new Error('Recibo bancário inválido.');
    },
    async completeBankConnect(attemptId,itemId){
      if(!generation)throw new Error('A conexão exige a geração ativa.');
      await requireBoundOwner();
      const session=await client.auth.getSession();const token=session.data.session?.access_token;
      if(session.error||!token||session.data.session?.user.id!==boundOwner)throw new SyncFailure('login_required','FACTORY_OWNER_CHANGED');
      const query=new URLSearchParams({resource:'connect-complete',generation});
      const response=await fetch(bankEndpoint+'?'+query,{method:'POST',headers:{...bankHeaders(token),'Content-Type':'application/json'},body:JSON.stringify({attemptId,itemId}),cache:'no-store',signal:AbortSignal.timeout(40000)});
      if(!response.ok)throw new Error('Vínculo não confirmado (HTTP '+response.status+'). Confira novamente sem iniciar outra conexão.');
      const data=await response.json() as {connected?:unknown;itemId?:unknown};
      if(data.connected!==true||data.itemId!==itemId.toLowerCase())throw new Error('Recibo bancário inválido.');
    },
    async disconnectFactoryBanks(owner){
      if(generation)throw new Error('Desconexão restrita à recuperação da base anterior.');
      const session=await client.auth.getSession();
      const token=session.data.session?.access_token;
      if(session.error||!token||session.data.session?.user.id!==owner)throw new SyncFailure('login_required','SESSION_CHANGED');
      const response=await fetch(bankEndpoint+'?resource=disconnect-all',{method:'POST',headers:{...bankHeaders(token),'Content-Type':'application/json'},body:JSON.stringify({confirmation:'DESCONECTAR TODOS OS BANCOS'}),cache:'no-store',signal:AbortSignal.timeout(180000)});
      if(!response.ok)throw new Error('Não foi possível confirmar a desconexão de todos os bancos (HTTP '+response.status+'). A exclusão continua bloqueada.');
      const receipt=await response.json() as {disconnected?:unknown;verified?:unknown;total?:unknown;unconfirmed?:unknown};
      if(receipt.disconnected!==true||typeof receipt.verified!=='number'||!Number.isInteger(receipt.verified)||receipt.verified<1||receipt.verified>50||receipt.verified!==receipt.total||receipt.unconfirmed!==0)throw new Error('Recibo bancário inválido. A exclusão continua bloqueada.');
      return {disconnected:true,verified:receipt.verified,total:receipt.verified};
    },
    async refreshBank(itemId) {
      const session=await client.auth.getSession();
      const token=session.data.session?.access_token;
      if(generation&&session.data.session?.user.id!==boundOwner)throw new SyncFailure('login_required','FACTORY_OWNER_CHANGED');
      if(session.error||!token)throw new SyncFailure('login_required','NO_SESSION');
      const response=await fetch(bankEndpoint+'?'+new URLSearchParams({resource:'refresh',itemId,...(generation?{generation}:{})}),{
        method:'POST',
        headers:bankHeaders(token),
        cache:'no-store',
        signal:AbortSignal.timeout(20000),
      });
      if(!response.ok){
        let upstream:number|undefined;
        try{const body=await response.json() as {upstreamStatus?:number};upstream=body.upstreamStatus;}catch{/* No sensitive upstream details. */}
        if(response.status===403)throw new Error('Acesso Google não autorizado para atualizar a conexão.');
        if(response.status===429||upstream===429)throw new Error('Limite de atualização: tente novamente mais tarde.');
        if(upstream===409)throw new Error('A Pluggy já está atualizando essa conexão. Aguarde o término.');
        if(upstream===400||upstream===403)throw new Error('A Pluggy não permitiu atualização direta. A conexão pode exigir autorização no Meu Pluggy ou no banco.');
        throw new Error('Não foi possível solicitar atualização bancária (HTTP '+response.status+').');
      }
      return response.json() as Promise<{started:boolean;status?:string;lastUpdatedAt?:string|null}>;
    },
    async logout() {try {const {error}=await client.auth.signOut({scope:'local'});if(error) throw mapRemoteError(error);}finally {clearLocalSession();}},
    onChange(callback) {const {data}=client.auth.onAuthStateChange((event,session)=>{if(event==='INITIAL_SESSION')return;setTimeout(()=>callback(session?.user.id),0);});return ()=>data.subscription.unsubscribe();},
  };
  const watchRevisions:NonNullable<SyncTransport['watchRevisions']>=(owner,onHint)=>{
    assertEntityId(owner);
    let stopped=false;
    let channel:ReturnType<typeof client.channel>|undefined;
    void (async()=>{
      const {data,error}=await client.auth.getSession();
      const session=data.session;
      if(stopped||error||session?.user.id!==owner||!session.access_token)return;
      await client.realtime.setAuth(session.access_token);
      if(stopped)return;
      if(realtimeMode==='postgres_changes'){
        // CDC only: the owner-restricted sync head contains no financial records.
        // The subscription uses an authenticated JWT and RLS, not Broadcast.
        channel=client.channel('atlas:sync-head:'+owner);
        const filter={schema:'atlas_private',table:'sync_heads',filter:'user_id=eq.'+owner};
        const changed=(event:{new:Record<string,unknown>})=>{
          const row=event.new;
          if(stopped||!row||row.user_id!==owner)return;
          const revision=row.revision;
          // Do not interpret or apply the payload as a financial operation.
          if((typeof revision==='number'&&Number.isSafeInteger(revision)&&revision>=0)||
             (typeof revision==='string'&&/^(0|[1-9]\d{0,18})$/.test(revision)))onHint();
        };
        channel.on('postgres_changes',{...filter,event:'INSERT'},changed)
          .on('postgres_changes',{...filter,event:'UPDATE'},changed)
          .subscribe(status=>{if(!stopped&&status==='SUBSCRIBED')onHint();});
      }else{
        channel=client.channel('atlas:revision:'+owner,{config:{private:true}});
        channel.on('broadcast',{event:'revision_changed'},({payload})=>{
          if(!stopped&&typeof payload?.revision==='string'&&/^(0|[1-9]\d{0,18})$/.test(payload.revision))onHint();
        }).subscribe(status=>{if(!stopped&&status==='SUBSCRIBED')onHint();});
      }
    })().catch(()=>{/* Polling and focus remain authoritative and available. */});
    return ()=>{stopped=true;if(channel)void client.removeChannel(channel).catch(()=>{});};
  };
  return {auth,transport:{apply:async(envelope:SyncEnvelope)=>{assertEnvelope(envelope);if(generation&&(envelope.userId!==boundOwner||envelope.kind==='bootstrap'))throw new Error('Operação incompatível com a geração ativa.');return workspaceRpc<Receipt>('i3_apply',{p_envelope:envelope});},pull:(after:string,through:string|null)=>workspaceRpc<ChangePage>('i3_pull',{p_after:after,p_through:through,p_limit:10}),...(realtimeEnabled&&!generation?{watchRevisions}:{})}};
}

/** Never expose raw PostgreSQL/Auth messages (which can contain submitted data or URLs). */
export function mapRemoteError(error:{code?:string|undefined;status?:number|undefined;message?:string|undefined;name?:string|undefined}):SyncFailure {
  const code=error.code??'';const status=error.status??0;
  if(status===401||error.name==='AuthSessionMissingError'||['PGRST301','PGRST302','bad_jwt','session_not_found','refresh_token_not_found','refresh_token_already_used'].includes(code)) return new SyncFailure('login_required','AUTHENTICATE_AGAIN');
  if(code==='42501'&&error.message==='RECOVERY_WRITE_FROZEN')return new SyncFailure('retry_later','RECOVERY_WRITE_FROZEN');
  if(status===403||code==='42501') return new SyncFailure('access_denied','REMOTE_ACCESS_BLOCKED');
  if(status===402||status===429||code==='PGRST003'||code==='53300') return new SyncFailure('quota','REMOTE_LIMIT');
  if(status===409||['23505','23514','23503','22023'].includes(code)) return new SyncFailure('conflict',code==='22023'?'INVALID_OR_REUSED_OPERATION':'CONCURRENT_FINANCIAL_CHANGE');
  if(status>=500) return new SyncFailure('retry_later','SERVER_UNAVAILABLE');
  return new SyncFailure('offline','CONNECTION_NOT_CONFIRMED');
}
