/**
 * Read-only bank gateway. No bank payments, transfers or Atlas ledger writes.
 * Every request checks both the configured Google owner and active Atlas access.
 * The optional refresh is a Pluggy snapshot refresh, protected by an atomic DB claim.
 * No bank identifiers, credentials or privileged Supabase keys in this module.
 */
type Env=(name:string)=>string|undefined;
type Options={env:Env;fetch?:typeof fetch;now?:()=>number};
const origin='https://suaneden.github.io';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Vary':'Origin'};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v);
const validDate=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function config(env:Env){
 const owner=env('ATLAS_PLUGGY_OWNER_ID');
 const items=(env('ATLAS_PLUGGY_ITEM_IDS')??'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
 const url=env('SUPABASE_URL');
 const clientId=env('PLUGGY_CLIENT_ID'),clientSecret=env('PLUGGY_CLIENT_SECRET');
 let publishable:string|undefined;
 try{
  const keys=JSON.parse(env('SUPABASE_PUBLISHABLE_KEYS')??'{}') as {default?:unknown};
  publishable=typeof keys.default==='string'?keys.default:env('SUPABASE_ANON_KEY');
 }catch{return null;}
 if(!uuid(owner)||!items.length||items.length>50||items.some(s=>!uuid(s))||new Set(items).size!==items.length||!url||!publishable||!clientId||!clientSecret)return null;
 try{const parsed=new URL(url);if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.port||parsed.pathname!=='/'||parsed.search||parsed.hash||!parsed.hostname.endsWith('.supabase.co'))return null;}catch{return null;}
 // Never accept an explicit secret/service-role key as the public request key.
 if(publishable.startsWith('sb_secret_'))return null;
 let names:Record<string,unknown>={};
 try{const raw:unknown=JSON.parse(env('ATLAS_PLUGGY_ITEM_NAMES')??'{}');if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;names=raw as Record<string,unknown>;}catch{return null;}
 const labels=new Map<string,string>();
 for(const [id,name] of Object.entries(names)){
  if(!items.includes(id.toLowerCase())||labels.has(id.toLowerCase())||typeof name!=='string'||!name.trim()||name.length>80||/[\x00-\x1f\x7f]/.test(name))return null;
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
 function rpc(c:Config,token:string,name:'i3_readiness'|'pluggy_claim_refresh',body:object){
  return request(new URL('/rest/v1/rpc/'+name,c.url),{method:'POST',headers:{Authorization:'Bearer '+token,apikey:c.publishable,'Content-Type':'application/json','Content-Profile':'api','Accept-Profile':'api'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 }
 async function authorized(c:Config,token:string){
  const r=await request(new URL('/auth/v1/user',c.url),{headers:{Authorization:'Bearer '+token,apikey:c.publishable},signal:AbortSignal.timeout(10000)});
  if(!r.ok)return false;
  const user=await r.json() as {id?:string;email_confirmed_at?:string;identities?:{provider?:string}[]};
  if(user.id?.toLowerCase()!==c.owner||!user.email_confirmed_at||!user.identities?.some(i=>i.provider==='google'))return false;
  const access=await rpc(c,token,'i3_readiness',{});
  if(!access.ok)return false;
  const readiness=await access.json() as {protocolVersion?:unknown;financialSchemaVersion?:unknown;financialWritesEnabled?:unknown};
  return readiness.protocolVersion===1&&[2,3,4].includes(readiness.financialSchemaVersion as number)&&typeof readiness.financialWritesEnabled==='boolean';
 }
 async function ownsAccount(c:Config,id:string){
  const r=await request('https://api.pluggy.ai/accounts/'+encodeURIComponent(id),{headers:{'X-API-KEY':await key(c)},signal:AbortSignal.timeout(12000)});
  if(!r.ok)return false;
  const a=await r.json() as {itemId?:unknown};
  return uuid(a.itemId)&&c.items.has(a.itemId.toLowerCase());
 }
 return async(req:Request):Promise<Response>=>{
  const from=req.headers.get('Origin');
  // Preflight never accesses credentials, Auth, Pluggy or financial data.
  // Return the single canonical allowed origin even for an unrecognized caller;
  // browsers with any other origin still cannot read or send the actual request.
  if(req.method==='OPTIONS'){
   if(from&&from!==origin)console.warn('atlas-pluggy: preflight origin mismatch');
   return new Response(null,{status:204,headers:cors});
  }
  if(from&&from!==origin)return reply(403,{error:'Origem não autorizada.'});
  if(req.method!=='GET'&&req.method!=='POST')return reply(405,{error:'Método não permitido.'});
  try{
   const token=/^Bearer (\S+)$/.exec(req.headers.get('Authorization')??'')?.[1];
   if(!token)return reply(403,{error:'Acesso não autorizado.'});
   const c=config(env);
   if(!c){console.warn('atlas-pluggy: configuration invalid',JSON.stringify({ownerConfigured:!!env('ATLAS_PLUGGY_OWNER_ID'),itemsConfigured:!!env('ATLAS_PLUGGY_ITEM_IDS'),clientConfigured:!!env('PLUGGY_CLIENT_ID'),secretConfigured:!!env('PLUGGY_CLIENT_SECRET')}));return reply(503,{error:'Integração bancária não configurada.',code:'BANK_CONFIG_INVALID'});}
   if(!await authorized(c,token))return reply(403,{error:'Acesso não autorizado.'});
   const q=new URL(req.url).searchParams;
   const resource=q.get('resource'),item=q.get('itemId'),account=q.get('accountId'),after=q.get('after'),next=q.get('next'),dateFrom=q.get('dateFrom');
   const allowed:Record<string,string[]>={session:[],connections:[],item:['itemId'],accounts:['itemId'],balance:['accountId'],bills:['accountId','after'],transactions:['accountId','after','next','dateFrom'],refresh:['itemId']};
   if(!resource||!Object.hasOwn(allowed,resource)||[...q.keys()].some(k=>q.getAll(k).length!==1||!['resource',...allowed[resource]!].includes(k)))return reply(400,{error:'Parâmetros inválidos.'});
   if(req.method==='POST'){
    if(resource!=='refresh'||!uuid(item)||!c.items.has(item.toLowerCase()))return reply(403,{error:'Atualização não autorizada.'});
    if(env('ATLAS_PLUGGY_REFRESH_ENABLED')!=='1')return reply(503,{error:'Atualização bancária ainda não liberada.'});
    const claim=await rpc(c,token,'pluggy_claim_refresh',{p_item_id:item});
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
