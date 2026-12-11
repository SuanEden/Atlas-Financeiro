/**
 * Bank gateway: read-only financial access and explicit recovery-only connection revocation.
 * No bank payments, transfers or Atlas ledger writes.
 * Every request checks both the configured Google owner and active Atlas access.
 * The optional refresh is a Pluggy snapshot refresh, protected by an atomic DB claim.
 * No bank identifiers, credentials or privileged Supabase keys in this module.
 */
type Env=(name:string)=>string|undefined;
type Options={env:Env;fetch?:typeof fetch;now?:()=>number};
const origin='https://suaneden.github.io';
const allowedOrigins=new Set([origin,'https://atlas-financeiro-nine.vercel.app']);
const cors={'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Vary':'Origin'};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v);
const validDate=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;

function config(env:Env,invalid:(reason:string)=>null){
 const owner=env('ATLAS_PLUGGY_OWNER_ID')?.trim();
 const items=(env('ATLAS_PLUGGY_ITEM_IDS')??'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
 const url=env('SUPABASE_URL')?.trim();
 const clientId=env('PLUGGY_CLIENT_ID'),clientSecret=env('PLUGGY_CLIENT_SECRET');
 let publishable:string|undefined;
 try{
  const keys:unknown=JSON.parse(env('SUPABASE_PUBLISHABLE_KEYS')??'{}');
  if(keys&&typeof keys==='object'&&!Array.isArray(keys)&&'default' in keys&&typeof keys.default==='string')publishable=keys.default.trim();
 }catch{/* Fall back only to the separately provisioned public legacy key. */}
 publishable ||= env('SUPABASE_ANON_KEY')?.trim();
 if(!uuid(owner))return invalid('OWNER_FORMAT');
 if(!items.length||items.length>50||items.some(s=>!uuid(s))||new Set(items).size!==items.length)return invalid('ITEM_IDS_FORMAT');
 if(!clientId?.trim()||!clientSecret?.trim())return invalid('PLUGGY_CREDENTIALS_MISSING');
 if(!url)return invalid('SUPABASE_URL_MISSING');
 try{const parsed=new URL(url);if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.port||parsed.pathname!=='/'||parsed.search||parsed.hash||!parsed.hostname.endsWith('.supabase.co'))return invalid('SUPABASE_URL_FORMAT');}catch{return invalid('SUPABASE_URL_FORMAT');}
 // Accept a public key or a legacy JWT explicitly carrying the anon role.
 if(!publishable)return invalid('PUBLIC_KEY_MISSING');
 if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishable)){
  try{
   const parts=publishable.split('.');
   if(parts.length!==3||!parts[1])return invalid('PUBLIC_KEY_FORMAT');
   const payload=JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')));
   if(payload?.role!=='anon')return invalid('PUBLIC_KEY_FORMAT');
  }catch{return invalid('PUBLIC_KEY_FORMAT');}
 }
 let names:Record<string,unknown>={};
 try{const raw:unknown=JSON.parse(env('ATLAS_PLUGGY_ITEM_NAMES')??'{}');if(!raw||typeof raw!=='object'||Array.isArray(raw))return invalid('ITEM_NAMES_FORMAT');names=raw as Record<string,unknown>;}catch{return invalid('ITEM_NAMES_FORMAT');}
 const labels=new Map<string,string>();
 for(const [id,name] of Object.entries(names)){
  if(!items.includes(id.toLowerCase())||labels.has(id.toLowerCase())||typeof name!=='string'||!name.trim()||name.length>80||/[\x00-\x1f\x7f]/.test(name))return invalid('ITEM_NAMES_FORMAT');
  labels.set(id.toLowerCase(),name.trim());
 }
 const connections=items.map((id,i)=>({id,name:labels.get(id)??'Conexão '+(i+1)}));
 return {owner:owner.toLowerCase(),items:new Set(items),connections,url,publishable,clientId,clientSecret};
}
type Config=NonNullable<ReturnType<typeof config>>;
export function createPluggyHandler({env,fetch:request=fetch,now=Date.now}:Options){
 let cached:{value:string;expires:number;credentials:string}|undefined;
 async function key(c:Config):Promise<string>{
  const credentials=c.clientId+'\n'+c.clientSecret;
  if(cached?.credentials===credentials&&cached.expires>now())return cached.value;
  const r=await request('https://api.pluggy.ai/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clientId:c.clientId,clientSecret:c.clientSecret}),signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw new Error('Pluggy authentication unavailable');
  const j=await r.json() as {apiKey?:unknown};
  if(typeof j.apiKey!=='string'||!j.apiKey)throw new Error('Pluggy authentication response invalid');
  cached={value:j.apiKey,expires:now()+100*60*1000,credentials};
  return j.apiKey;
 }
 function rpc(c:Config,token:string,name:'i3_readiness'|'pluggy_claim_refresh'|'i4_bank_connections'|'i4_bank_claim_refresh',body:object){
  return request(new URL('/rest/v1/rpc/'+name,c.url),{method:'POST',headers:{Authorization:'Bearer '+token,apikey:c.publishable,'Content-Type':'application/json','Content-Profile':'api','Accept-Profile':'api'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 }
 // The service credential never leaves the edge function. The DB role has
 // execution rights only on the two dedicated connection-registration RPCs.
 function connectRpc(c:Config,secret:string,name:'bank_connect_begin'|'bank_connect_register'|'bank_external_consent_pending'|'bank_external_consent_register',body:object){
  return request(new URL('/rest/v1/rpc/'+name,c.url),{method:'POST',headers:{Authorization:'Bearer '+secret,apikey:secret,'Content-Type':'application/json','Content-Profile':'api','Accept-Profile':'api'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 }
 const readProducts=['ACCOUNTS','TRANSACTIONS','CREDIT_CARDS'];
 type ConnectConnector={id?:unknown;name?:unknown;country?:unknown;type?:unknown;isOpenFinance?:unknown;isSandbox?:unknown};
 // MeuPluggy is the documented personal-use connector, not a regulated
 // connector itself. It mirrors the owner's separately authorized banks.
 function supportedConnector(value:unknown):value is ConnectConnector&{id:number}{
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const row=value as ConnectConnector;
  if(typeof row.id!=='number'||!Number.isSafeInteger(row.id)||row.id<=0||row.country!=='BR'||row.isSandbox!==false)return false;
  return (row.isOpenFinance===true&&['PERSONAL_BANK','BUSINESS_BANK'].includes(String(row.type)))||
   (row.id===200&&typeof row.name==='string'&&/^meu\s*pluggy$/i.test(row.name.trim())&&row.type==='PERSONAL_BANK'&&row.isOpenFinance===false);
 }
 function connectDiagnostic(stage:string,detail:Record<string,unknown>={}){
  console.warn('atlas-pluggy: connect unavailable',JSON.stringify({stage,...detail}));
 }
 async function authorized(c:Config,token:string){
  const r=await request(new URL('/auth/v1/user',c.url),{headers:{Authorization:'Bearer '+token,apikey:c.publishable},signal:AbortSignal.timeout(10000)});
  if(!r.ok)return null;
  const user=await r.json() as {id?:string;email_confirmed_at?:string;identities?:{provider?:string}[]};
  if(user.id?.toLowerCase()!==c.owner||!user.email_confirmed_at||!user.identities?.some(i=>i.provider==='google'))return null;
  const access=await rpc(c,token,'i3_readiness',{});
  if(!access.ok)return null;
  const readiness=await access.json() as {protocolVersion?:unknown;financialSchemaVersion?:unknown;financialWritesEnabled?:unknown;recoveryFrozen?:unknown;bankConnectionsDisabled?:unknown;factoryResetPending?:unknown;bankRevocationStarted?:unknown;bankRevocationItems?:unknown};
  if(readiness.protocolVersion!==1||![2,3,4].includes(readiness.financialSchemaVersion as number)||typeof readiness.financialWritesEnabled!=='boolean'||(readiness.recoveryFrozen!==undefined&&typeof readiness.recoveryFrozen!=='boolean')||(readiness.bankConnectionsDisabled!==undefined&&typeof readiness.bankConnectionsDisabled!=='boolean')||(readiness.factoryResetPending!==undefined&&typeof readiness.factoryResetPending!=='boolean')||(readiness.bankRevocationStarted!==undefined&&typeof readiness.bankRevocationStarted!=='boolean')||(readiness.recoveryFrozen===true&&readiness.financialWritesEnabled))return null;
  return {frozen:readiness.recoveryFrozen===true,bankDisabled:readiness.bankConnectionsDisabled===true,factoryResetPending:readiness.factoryResetPending===true,bankRevocationStarted:readiness.bankRevocationStarted===true,bankRevocationItems:readiness.bankRevocationItems};
 }
 async function ownsAccount(c:Config,id:string){
  const r=await request('https://api.pluggy.ai/accounts/'+encodeURIComponent(id),{headers:{'X-API-KEY':await key(c)},signal:AbortSignal.timeout(12000)});
  if(!r.ok)return false;
  const a=await r.json() as {itemId?:unknown};
  return uuid(a.itemId)&&c.items.has(a.itemId.toLowerCase());
 }
 return async(req:Request):Promise<Response>=>{
  const from=req.headers.get('Origin');
  const permitted=from===null||allowedOrigins.has(from);
  const headers={...cors,...(permitted?{'Access-Control-Allow-Origin':from??origin}:{})};
  const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  if(!permitted)return reply(403,{error:'Origem não autorizada.'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='GET'&&req.method!=='POST')return reply(405,{error:'Método não permitido.'});
  try{
   const token=/^Bearer (\S+)$/.exec(req.headers.get('Authorization')??'')?.[1];
   if(!token)return reply(403,{error:'Acesso não autorizado.'});
   let c=config(env,reason=>{console.warn('atlas-pluggy: configuration invalid',JSON.stringify({reason}));return null;});
   if(!c)return reply(503,{error:'Integração bancária não configurada.',code:'BANK_CONFIG_INVALID'});
   const access=await authorized(c,token);
   if(!access)return reply(403,{error:'Acesso não autorizado.'});
   const q=new URL(req.url).searchParams;
   const resource=q.get('resource'),generation=q.get('generation'),item=q.get('itemId'),account=q.get('accountId'),after=q.get('after'),next=q.get('next'),dateFrom=q.get('dateFrom');
   const allowed:Record<string,string[]>={session:[],connections:[],item:['itemId'],accounts:['itemId'],balance:['accountId'],bills:['accountId','after'],transactions:['accountId','after','next','dateFrom'],refresh:['itemId'],'disconnect-all':[],'connect-start':[],'connect-complete':[],'connect-existing':[]};
   if(!resource||!Object.hasOwn(allowed,resource)||[...q.keys()].some(k=>q.getAll(k).length!==1||!['resource',...(resource==='disconnect-all'?[]:['generation']),...allowed[resource]!].includes(k)))return reply(400,{error:'Parâmetros inválidos.'});
   // Freeze is checked on every request, including old clients. No bank reads
   // or refresh may continue while factory reset is prepared or bank access disabled.
   if(resource==='disconnect-all'){
    if(req.method!=='POST')return reply(405,{error:'Método não permitido.'});
    if(!access.frozen||!access.factoryResetPending||!access.bankRevocationStarted)return reply(403,{error:'Desconexão exige uma restauração de fábrica preparada pelo administrador.'});
    if(req.headers.get('Content-Type')?.split(';')[0]?.trim()!=='application/json')return reply(400,{error:'Confirmação inválida.'});
    const raw=await req.text();
    if(raw.length>256)return reply(400,{error:'Confirmação inválida.'});
    let confirmation:unknown;
    try{confirmation=JSON.parse(raw);}catch{return reply(400,{error:'Confirmação inválida.'});}
    if(!confirmation||typeof confirmation!=='object'||Array.isArray(confirmation)||Object.keys(confirmation).length!==1||!('confirmation' in confirmation)||confirmation.confirmation!=='DESCONECTAR TODOS OS BANCOS')return reply(400,{error:'Confirmação inválida.'});
    const inventory=access.bankRevocationItems;
    if(!Array.isArray(inventory)||inventory.length!==c.items.size||inventory.some(id=>!uuid(id)||!c!.items.has(id.toLowerCase()))||new Set(inventory.map(id=>String(id).toLowerCase())).size!==inventory.length)return reply(409,{error:'Inventário bancário divergente da restauração preparada.'});
    const apiKey=await key(c);let verified=0,unconfirmed=0;
    // Only the administrator-configured owner item list is eligible. No arbitrary
    // client item ID is accepted. Repeated requests first check absence.
    for(const id of c.items){
     try{
      const endpoint='https://api.pluggy.ai/items/'+encodeURIComponent(id);
      const headers={'X-API-KEY':apiKey};
      const before=await request(endpoint,{headers,signal:AbortSignal.timeout(15000)});
      if(before.status===404||before.status===410){verified++;continue;}
      if(!before.ok){unconfirmed++;continue;}
      const item=await before.json() as {id?:unknown};
      if(!uuid(item.id)||item.id.toLowerCase()!==id){unconfirmed++;continue;}
      const removed=await request(endpoint,{method:'DELETE',headers,signal:AbortSignal.timeout(15000)});
      if(!removed.ok&&removed.status!==404&&removed.status!==410){unconfirmed++;continue;}
      // DELETE response alone is not proof that the item is no longer reachable.
      const after=await request(endpoint,{headers,signal:AbortSignal.timeout(15000)});
      if(after.status===404||after.status===410)verified++;else unconfirmed++;
     }catch{unconfirmed++;}
    }
    return reply(unconfirmed===0?200:502,{disconnected:unconfirmed===0,verified,unconfirmed,total:c.items.size});
   }
   if(generation!==null){
    if(!uuid(generation)||!access.frozen||!access.bankDisabled||access.factoryResetPending)return reply(403,{error:'Geração bancária não autorizada.'});
    const grant=await rpc(c,token,'i4_bank_connections',{p_generation:generation});
    if(!grant.ok)return reply(403,{error:'Geração bancária não autorizada.'});
    const ids:unknown=await grant.json();
    if(!Array.isArray(ids)||ids.length>50||ids.some(id=>!uuid(id))||new Set(ids.map(id=>String(id).toLowerCase())).size!==ids.length)return reply(503,{error:'Autorizações bancárias indisponíveis.'});
    const permitted=new Set(ids.map(id=>String(id).toLowerCase()));
    // Active-generation grants are the authoritative inventory. Legacy static
    // IDs are still used only for the old-generation revocation workflow.
    const connections=[...permitted].map((id,i)=>c!.connections.find(row=>row.id===id)??{id,name:'Conexão '+(i+1)});
    c={...c,connections,items:permitted};
   }else if(access.frozen||access.bankDisabled){
    if(req.method==='GET'&&resource==='connections')return reply(200,{results:[]});
    if(req.method==='GET'&&resource==='session')return reply(200,{authorized:true});
    return reply(403,{error:'Conexões bancárias suspensas.'});
   }
   if(resource==='connect-start'||resource==='connect-complete'||resource==='connect-existing'){
    if(req.method!=='POST')return reply(405,{error:'Método não permitido.'});
    // The request-wide CORS allowlist already rejected every external origin.
    // Use the same approved origin policy for all banking actions; do not
    // impose a second, narrower origin list after verified owner authentication.
    // A valid owner JWT, generation grant and write-authorized registry remain required.
    if(!generation||!access.frozen||!access.bankDisabled||access.factoryResetPending){
     console.warn('atlas-pluggy: connect denied',JSON.stringify({stage:'generation_context',generationPresent:!!generation,frozen:access.frozen,bankDisabled:access.bankDisabled,resetPending:access.factoryResetPending}));
     return reply(403,{error:'Nova conexão exige a geração ativa no NEXO Bank.',code:'BANK_CONNECT_CONTEXT'});
    }
    // Check the credential before issuing a Connect Token; no elevated key is
    // included in any reply, callback, client state or provider request.
    const secret=env('SUPABASE_SERVICE_ROLE_KEY')?.trim();
    if(!secret)return reply(503,{error:'Registro seguro de novas conexões indisponível.',code:'BANK_CONNECT_REGISTRY'});
    if(req.headers.get('Content-Type')?.split(';')[0]?.trim()!=='application/json')return reply(400,{error:'Solicitação inválida.'});
    const raw=await req.text();if(raw.length>512)return reply(400,{error:'Solicitação inválida.'});
    let body:Record<string,unknown>;try{body=JSON.parse(raw);}catch{return reply(400,{error:'Solicitação inválida.'});}
    if(!body||typeof body!=='object'||Array.isArray(body))return reply(400,{error:'Solicitação inválida.'});
    if(resource==='connect-existing'){
     if(Object.keys(body).length!==1||body.confirmation!=='VINCULAR CONEXAO EXISTENTE')return reply(400,{error:'Confirme o vínculo existente.'});
     const ticketResponse=await connectRpc(c,secret,'bank_external_consent_pending',{p_owner:c.owner,p_generation:generation});
     if(!ticketResponse.ok)return reply(503,{error:'Conferência do vínculo indisponível.'});
     const ticket=await ticketResponse.json() as {ticketId?:unknown;itemId?:unknown}|null;
     if(ticket===null)return reply(404,{error:'Nenhuma conexão previamente autorizada aguarda vínculo.'});
     if(!uuid(ticket.ticketId)||!uuid(ticket.itemId))return reply(503,{error:'Solicitação de vínculo inválida.'});
     const id=ticket.itemId.toLowerCase();
     const provider=await request('https://api.pluggy.ai/items/'+encodeURIComponent(id),{headers:{'X-API-KEY':await key(c)},signal:AbortSignal.timeout(15000)});
     if(!provider.ok)return reply(502,{error:'Não foi possível confirmar a conexão na Pluggy.',upstreamStatus:provider.status});
     const detail=await provider.json() as {id?:unknown;createdAt?:unknown;status?:unknown;executionStatus?:unknown;consentExpiresAt?:unknown;products?:unknown;connector?:ConnectConnector};
     if(!uuid(detail.id)||detail.id.toLowerCase()!==id||!supportedConnector(detail.connector)||typeof detail.createdAt!=='string'||!Number.isFinite(Date.parse(detail.createdAt))||!Array.isArray(detail.products)||!detail.products.includes('ACCOUNTS'))return reply(403,{error:'Dados do vínculo não correspondem à autorização revisada.'});
     if(detail.status!=='UPDATED'||detail.executionStatus!=='SUCCESS'||(detail.consentExpiresAt!=null&&(typeof detail.consentExpiresAt!=='string'||!(Date.parse(detail.consentExpiresAt)>now()))))return reply(409,{error:'O item ainda não possui atualização e consentimento válidos.'});
     const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['dashboard-reviewed',c.owner,generation,ticket.ticketId,id,detail.createdAt])));
     const digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
     const saved=await connectRpc(c,secret,'bank_external_consent_register',{p_owner:c.owner,p_generation:generation,p_ticket:ticket.ticketId,p_item:id,p_created_at:detail.createdAt,p_digest:digest});
     if(!saved.ok||await saved.json()!==true)return reply(409,{error:'O vínculo não foi confirmado. Confira a autorização.'});
     return reply(200,{connected:true,itemId:id});
    }
    if(resource==='connect-start'){
     if(Object.keys(body).length!==1||body.confirmation!=='CONECTAR BANCO')return reply(400,{error:'Confirme a nova conexão.'});
     if(c.items.size>=50)return reply(409,{error:'Limite de conexões atingido.'});
     const attempt=await connectRpc(c,secret,'bank_connect_begin',{p_owner:c.owner,p_generation:generation});
     if(!attempt.ok){
      let dbCode='UNKNOWN';try{const data=await attempt.json() as {code?:unknown};if(typeof data.code==='string'&&/^[A-Z0-9]{5,10}$/.test(data.code))dbCode=data.code;}catch{}
      console.warn('atlas-pluggy: connect denied',JSON.stringify({stage:'begin_rpc',status:attempt.status,code:dbCode}));
      return reply(attempt.status===400?429:503,{error:'Nova sessão de consentimento indisponível.',code:attempt.status===400?'BANK_CONNECT_RATE_LIMIT':'BANK_CONNECT_REGISTRY'});
     }
     const a=await attempt.json() as {attemptId?:unknown;expiresAt?:unknown};
     if(!uuid(a.attemptId)||typeof a.expiresAt!=='string'||!Number.isFinite(Date.parse(a.expiresAt)))return reply(503,{error:'Sessão de consentimento inválida.'});
     let apiKey:string;
     try{apiKey=await key(c);}catch{connectDiagnostic('provider_auth');return reply(503,{error:'Autenticação da aplicação Pluggy indisponível.',code:'BANK_CONNECT_PROVIDER_AUTH'});}
     // The account may have only MeuPluggy enabled. Do not filter it out at the
     // provider. Validate each connector locally, without trusting pagination metadata.
     let available:{results?:unknown;totalPages?:unknown};
     try{
      const list=await request('https://api.pluggy.ai/connectors?sandbox=false',{headers:{'X-API-KEY':apiKey},signal:AbortSignal.timeout(15000)});
      if(!list.ok){connectDiagnostic('connector_list_http',{status:list.status});return reply(502,{error:'Não foi possível consultar instituições disponíveis.',code:'BANK_CONNECT_CONNECTORS',upstreamStatus:list.status});}
      available=await list.json() as typeof available;
     }catch{connectDiagnostic('connector_list_transport');return reply(503,{error:'Lista de instituições indisponível.',code:'BANK_CONNECT_CONNECTORS'});}
     if(!available||!Array.isArray(available.results)||available.results.length>1000){
      connectDiagnostic('connector_list_schema');return reply(503,{error:'Lista de instituições não confirmada.',code:'BANK_CONNECT_CONNECTORS'});
     }
     const connectorIds=[...new Set(available.results.filter(supportedConnector).map(row=>row.id))];
     if(!connectorIds.length){
      connectDiagnostic('no_eligible_connector',{returned:available.results.length,eligible:0});
      return reply(503,{error:'Nenhum conector MeuPluggy ou Open Finance habilitado nesta aplicação.',code:'BANK_CONNECT_NO_ELIGIBLE'});
     }
     let result:{accessToken?:unknown};
     try{
      const created=await request('https://api.pluggy.ai/connect_token',{method:'POST',headers:{'X-API-KEY':apiKey,'Content-Type':'application/json'},body:JSON.stringify({options:{clientUserId:'nexo-'+a.attemptId,avoidDuplicates:true,products:readProducts}}),signal:AbortSignal.timeout(15000)});
      if(!created.ok){connectDiagnostic('connect_token_http',{status:created.status});return reply(502,{error:'A Pluggy não liberou a conexão.',code:'BANK_CONNECT_TOKEN',upstreamStatus:created.status});}
      result=await created.json() as typeof result;
     }catch{connectDiagnostic('connect_token_transport');return reply(503,{error:'Token de consentimento indisponível.',code:'BANK_CONNECT_TOKEN'});}
     if(!result||typeof result.accessToken!=='string'||!result.accessToken||result.accessToken.length>16384){connectDiagnostic('connect_token_schema');return reply(503,{error:'Token de consentimento inválido.',code:'BANK_CONNECT_TOKEN'});}
     console.info('atlas-pluggy: connect ready',JSON.stringify({eligible:connectorIds.length,meuPluggy:connectorIds.includes(200)}));
     return reply(200,{connectToken:result.accessToken,attemptId:a.attemptId,expiresAt:a.expiresAt,connectorIds});
    }
    if(Object.keys(body).length!==2||!uuid(body.attemptId)||!uuid(body.itemId))return reply(400,{error:'Identificador de consentimento inválido.'});
    const id=body.itemId.toLowerCase(),attempt=body.attemptId.toLowerCase();
    const result=await request('https://api.pluggy.ai/items/'+encodeURIComponent(id),{headers:{'X-API-KEY':await key(c)},signal:AbortSignal.timeout(15000)});
    if(!result.ok)return reply(403,{error:'O consentimento não corresponde a esta conexão.'});
    const detail=await result.json() as {id?:unknown;clientUserId?:unknown;createdAt?:unknown;status?:unknown;executionStatus?:unknown;consentExpiresAt?:unknown;products?:unknown;connector?:ConnectConnector};
    if(!uuid(detail.id)||detail.id.toLowerCase()!==id||detail.clientUserId!=='nexo-'+attempt||!supportedConnector(detail.connector)||typeof detail.createdAt!=='string'||!Number.isFinite(Date.parse(detail.createdAt)))return reply(403,{error:'O consentimento não corresponde a esta conexão.'});
    if(!Array.isArray(detail.products)||!detail.products.includes('ACCOUNTS')||detail.products.some(product=>typeof product!=='string'||!readProducts.includes(product)))return reply(403,{error:'Escopo de leitura não confirmado pelo provedor.'});
    if(detail.status!=='UPDATED'||detail.executionStatus!=='SUCCESS'||(detail.consentExpiresAt!=null&&(typeof detail.consentExpiresAt!=='string'||!(Date.parse(detail.consentExpiresAt)>now()))))return reply(409,{error:'Consentimento ainda não confirmado. Confira novamente sem criar outro vínculo.'});
    // Stable evidence digest, not a claim from the browser.
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([c.owner,generation,attempt,id,detail.createdAt])));
    const digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
    const saved=await connectRpc(c,secret,'bank_connect_register',{p_owner:c.owner,p_generation:generation,p_attempt:attempt,p_item:id,p_created_at:detail.createdAt,p_digest:digest});
    if(!saved.ok||await saved.json()!==true)return reply(409,{error:'O vínculo não foi registrado. Confira a autorização antes de tentar novamente.'});
    return reply(200,{connected:true,itemId:id});
   }
   if(req.method==='POST'){
    if(resource!=='refresh'||!uuid(item)||!c.items.has(item.toLowerCase()))return reply(403,{error:'Atualização não autorizada.'});
    if(env('ATLAS_PLUGGY_REFRESH_ENABLED')!=='1')return reply(503,{error:'Atualização bancária ainda não liberada.'});
    const claim=generation?await rpc(c,token,'i4_bank_claim_refresh',{p_generation:generation,p_item_id:item}):await rpc(c,token,'pluggy_claim_refresh',{p_item_id:item});
    if(!claim.ok)return reply(503,{error:'Proteção de atualização indisponível. Nenhuma atualização foi iniciada.'});
    if(await claim.json()!==true)return reply(429,{error:'Atualização não autorizada ou solicitada recentemente.'});
    // A failed or uncertain upstream request retains the DB claim; never retry blindly.
    const r=await request('https://api.pluggy.ai/items/'+encodeURIComponent(item),{method:'PATCH',headers:{'X-API-KEY':await key(c),'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000)});
    if(!r.ok)return reply(502,{error:'A Pluggy não confirmou a atualização.',upstreamStatus:r.status});
    const result=await r.json() as {status?:unknown;lastUpdatedAt?:unknown};
    return reply(202,{started:true,status:typeof result.status==='string'?result.status:'UPDATING',lastUpdatedAt:typeof result.lastUpdatedAt==='string'?result.lastUpdatedAt:null});
   }
   if(resource==='session')return reply(200,{authorized:true});
   if(resource==='connections')return reply(200,{results:c.connections});
   if(resource==='refresh')return reply(405,{error:'Método não permitido.'});
   let endpoint:URL;
   if(resource==='item'||resource==='accounts'){
    if(!uuid(item)||!c.items.has(item.toLowerCase()))return reply(403,{error:'Conexão não autorizada.'});
    endpoint=new URL(resource==='item'?'https://api.pluggy.ai/items/'+encodeURIComponent(item):'https://api.pluggy.ai/accounts');
    if(resource==='accounts')endpoint.searchParams.set('itemId',item);
   }else{
    if(!uuid(account))return reply(400,{error:'Conta inválida.'});
    if(resource==='balance')endpoint=new URL('https://api.pluggy.ai/accounts/'+encodeURIComponent(account)+'/balance');
    else if(resource==='bills'){
     const page=after??'1';
     if(!/^(?:[1-9]|[12][0-9]|30)$/.test(page))return reply(400,{error:'Página de faturas inválida.'});
     endpoint=new URL('https://api.pluggy.ai/bills');endpoint.searchParams.set('accountId',account);endpoint.searchParams.set('page',page);endpoint.searchParams.set('pageSize','100');
    }else if(resource==='transactions'){
     if(dateFrom!==null&&!validDate(dateFrom))return reply(400,{error:'Data inicial inválida.'});
     if(next!==null){
      if(after!==null||next.length>8192||!next.startsWith('?')||/[\x00-\x1f]/.test(next))return reply(400,{error:'Continuação inválida.'});
      const p=new URLSearchParams(next.slice(1)),cursor=p.get('after'),start=p.get('dateFrom');
      if(p.get('accountId')!==account||!cursor||cursor.length>2048||[...p.keys()].some(k=>p.getAll(k).length!==1||!['accountId','after','dateFrom','dateTo','pageSize','createdAtFrom'].includes(k)))return reply(400,{error:'Continuação bancária rejeitada.'});
      if(start&&dateFrom&&start.slice(0,10)<dateFrom)return reply(400,{error:'Período de continuação incompatível.'});
      endpoint=new URL('https://api.pluggy.ai/v2/transactions'+next);
     }else{
      endpoint=new URL('https://api.pluggy.ai/v2/transactions');endpoint.searchParams.set('accountId',account);
      if(dateFrom)endpoint.searchParams.set('dateFrom',dateFrom);
      if(after!==null){if(!after||after.length>2048||/[\x00-\x1f]/.test(after))return reply(400,{error:'Cursor inválido.'});endpoint.searchParams.set('after',after);}
     }
    }else return reply(400,{error:'Recurso inválido.'});
    if(!await ownsAccount(c,account))return reply(403,{error:'Conta não pertence a uma conexão autorizada.'});
   }
   const r=await request(endpoint,{headers:{'X-API-KEY':await key(c)},signal:AbortSignal.timeout(15000)});
   if(!r.ok)return reply(502,{error:'Não foi possível consultar a Pluggy.',upstreamStatus:r.status});
   return reply(200,await r.json());
  }catch{return reply(503,{error:'Serviço bancário temporariamente indisponível.'});}
 };
}
