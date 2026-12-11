import {describe,expect,it,vi} from 'vitest';
import {createPluggyHandler} from '../../supabase/functions/atlas-pluggy/handler';
const owner='11111111-1111-4111-8111-111111111111',old='22222222-2222-4222-8222-222222222222',fresh='33333333-3333-4333-8333-333333333333',generation='44444444-4444-4444-8444-444444444444',attempt='55555555-5555-4555-8555-555555555555';
const env:Record<string,string>={ATLAS_PLUGGY_OWNER_ID:owner,ATLAS_PLUGGY_ITEM_IDS:old,SUPABASE_URL:'https://synthetic.supabase.co',SUPABASE_ANON_KEY:'sb_publishable_synthetic',PLUGGY_CLIENT_ID:'synthetic-client',PLUGGY_CLIENT_SECRET:'synthetic-secret',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service'};
const json=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
function setup(opts:{wrongOwner?:boolean;wrongGeneration?:boolean;missingService?:boolean;wrongReference?:boolean;sandbox?:boolean;pending?:boolean;extraProduct?:boolean;registerDenied?:boolean;personalOnly?:boolean;noEligible?:boolean;listUnavailable?:boolean;externalTicket?:boolean;externalDenied?:boolean}={}){
 const calls:{url:URL;method:string;headers:Headers;body:unknown}[]=[];let grants:string[]=[];
 const fetcher=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=new URL(input instanceof Request?input.url:input.toString()),method=init?.method??'GET',headers=new Headers(init?.headers),body=init?.body?JSON.parse(String(init.body)):undefined;calls.push({url,method,headers,body});
  if(url.pathname==='/auth/v1/user')return json({id:opts.wrongOwner?old:owner,email_confirmed_at:'2026-01-01',identities:[{provider:'google'}]});
  if(url.pathname.endsWith('/i3_readiness'))return json({protocolVersion:1,financialSchemaVersion:4,financialWritesEnabled:false,recoveryFrozen:true,bankConnectionsDisabled:true,factoryResetPending:false,bankRevocationStarted:false});
  if(url.pathname.endsWith('/i4_bank_connections'))return opts.wrongGeneration||body.p_generation!==generation?json({},403):json(grants);
  if(url.pathname.endsWith('/bank_connect_begin'))return json({attemptId:attempt,expiresAt:'2026-12-11T15:30:00Z'});
  if(url.pathname.endsWith('/bank_external_consent_pending'))return json(opts.externalTicket?{ticketId:attempt,itemId:fresh}:null);
  if(url.pathname.endsWith('/bank_external_consent_register')){if(opts.externalDenied)return json({},403);grants=[body.p_item];return json(true);}
  if(url.pathname.endsWith('/bank_connect_register')){if(opts.registerDenied)return json({},403);grants=[body.p_item];return json(true);}
  if(url.hostname==='api.pluggy.ai'){
   if(url.pathname==='/auth')return json({apiKey:'synthetic-provider-key'});
   if(url.pathname==='/connectors'){
    if(opts.listUnavailable)return json({},503);
    if(opts.noEligible)return json({totalPages:0,results:[]});
    if(opts.personalOnly)return json({totalPages:2,results:[{id:200,name:'MeuPluggy',country:'BR',type:'PERSONAL_BANK',isOpenFinance:false,isSandbox:false},{id:201,name:'Direct bank',country:'BR',type:'PERSONAL_BANK',isOpenFinance:false,isSandbox:false}]});
    return json({totalPages:1,results:[{id:601,country:'BR',type:'PERSONAL_BANK',isOpenFinance:true,isSandbox:false},{id:602,country:'BR',type:'PERSONAL_BANK',isOpenFinance:true,isSandbox:true},{id:603,country:'BR',type:'PERSONAL_BANK',isOpenFinance:false,isSandbox:false}]});
   }
   if(url.pathname==='/connect_token')return json({accessToken:'synthetic-connect-token'});
   if(url.pathname==='/items/'+fresh)return json({id:fresh,clientUserId:opts.wrongReference?'foreign':'nexo-'+attempt,createdAt:'2026-12-11T15:01:00Z',status:opts.pending?'UPDATING':'UPDATED',executionStatus:'SUCCESS',products:opts.extraProduct?['ACCOUNTS','PAYMENT_DATA']:['ACCOUNTS','TRANSACTIONS'],connector:{id:opts.personalOnly?200:601,name:opts.personalOnly?'MeuPluggy':'Banco OF',isOpenFinance:!opts.personalOnly,isSandbox:!!opts.sandbox,country:'BR',type:'PERSONAL_BANK'}});
   if(url.pathname==='/items/'+old)return json({},404);
  }
  throw new Error('Unexpected request '+url.pathname);
 });
 const handler=createPluggyHandler({env:n=>opts.missingService&&n==='SUPABASE_SERVICE_ROLE_KEY'?undefined:env[n],fetch:fetcher as typeof fetch,now:()=>Date.parse('2026-12-11T15:02:00Z')});
 const call=(resource:string,body?:unknown,gen=generation,origin:string|null='https://suaneden.github.io')=>handler(new Request('https://synthetic.supabase.co/functions/v1/atlas-pluggy?resource='+resource+'&generation='+gen,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer synthetic-owner-token',...(origin===null?{}:{Origin:origin}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 return {call,calls};
}
describe('vínculo de item existente',()=>{
 it('confere somente o item preparado pelo administrador e não emite novo token',async()=>{
  const s=setup({externalTicket:true,personalOnly:true,wrongReference:true});
  const response=await s.call('connect-existing',{confirmation:'VINCULAR CONEXAO EXISTENTE'});
  expect(response.status).toBe(200);expect(await response.json()).toEqual({connected:true,itemId:fresh});
  expect(s.calls.find(c=>c.url.pathname.endsWith('/bank_external_consent_register'))?.body).toMatchObject({p_owner:owner,p_generation:generation,p_ticket:attempt,p_item:fresh});
  expect(s.calls.some(c=>c.url.pathname==='/connect_token'||c.method==='PATCH'||c.method==='DELETE')).toBe(false);
 });
 it('não aceita item indicado pelo navegador, ticket ausente ou provedor sem sucesso',async()=>{
  const absent=setup(),pending=setup({externalTicket:true,pending:true}),sandbox=setup({externalTicket:true,sandbox:true}),denied=setup({externalTicket:true,externalDenied:true});
  expect((await absent.call('connect-existing',{confirmation:'VINCULAR CONEXAO EXISTENTE',itemId:fresh})).status).toBe(400);
  expect((await absent.call('connect-existing',{confirmation:'VINCULAR CONEXAO EXISTENTE'})).status).toBe(404);
  expect(absent.calls.some(c=>c.url.hostname==='api.pluggy.ai')).toBe(false);
  expect((await pending.call('connect-existing',{confirmation:'VINCULAR CONEXAO EXISTENTE'})).status).toBe(409);
  expect((await sandbox.call('connect-existing',{confirmation:'VINCULAR CONEXAO EXISTENTE'})).status).toBe(403);
  expect((await denied.call('connect-existing',{confirmation:'VINCULAR CONEXAO EXISTENTE'})).status).toBe(409);
 });
});
describe('novo consentimento bancário',()=>{
 it('emite token de leitura para a geração ativa com referência criada pelo servidor',async()=>{
  const s=setup(),r=await s.call('connect-start',{confirmation:'CONECTAR BANCO'});
  expect(r.status).toBe(200);expect(await r.json()).toEqual({connectToken:'synthetic-connect-token',attemptId:attempt,expiresAt:'2026-12-11T15:30:00Z',connectorIds:[601]});
  const begin=s.calls.find(c=>c.url.pathname.endsWith('/bank_connect_begin'))!,token=s.calls.find(c=>c.url.pathname==='/connect_token')!;
  expect(begin.headers.get('Authorization')).toBe('Bearer synthetic-service');
  expect(begin.body).toEqual({p_owner:owner,p_generation:generation});
  expect(token.body).toEqual({options:{clientUserId:'nexo-'+attempt,avoidDuplicates:true,products:['ACCOUNTS','TRANSACTIONS','CREDIT_CARDS']}});
  expect(token.headers.get('X-API-KEY')).toBe('synthetic-provider-key');
  expect(token.headers.get('Authorization')).toBeNull();
  expect(s.calls.some(c=>c.url.pathname.endsWith('/bank_connect_register'))).toBe(false);
 });
 it('não emite token a outro titular, geração antiga, origem não autorizada ou sem credencial de registro',async()=>{
  for(const s of [setup({wrongOwner:true}),setup({wrongGeneration:true}),setup({missingService:true})]){
   expect((await s.call('connect-start',{confirmation:'CONECTAR BANCO'})).status).toBeGreaterThanOrEqual(400);
   expect(s.calls.some(c=>c.url.hostname==='api.pluggy.ai')).toBe(false);
  }
  const s=setup();expect((await s.call('connect-start',{confirmation:'CONECTAR BANCO'},generation,'https://other.invalid')).status).toBe(403);
  expect((await s.call('connect-start',{confirmation:'CONECTAR BANCO',itemId:old})).status).toBe(400);
  expect(s.calls.some(c=>c.url.hostname==='api.pluggy.ai')).toBe(false);
 });
 it('usa a mesma lista de origens já autorizadas para consulta e consentimento',async()=>{
  for(const origin of ['https://suaneden.github.io','https://atlas-financeiro-nine.vercel.app']){
   const s=setup();
   expect((await s.call('connections',undefined,generation,origin)).status).toBe(200);
   const response=await s.call('connect-start',{confirmation:'CONECTAR BANCO'},generation,origin);
   expect(response.status).toBe(200);
   expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin);
   expect((await s.call('connect-complete',{attemptId:attempt,itemId:fresh},generation,origin)).status).toBe(200);
  }
 });
 it('aceita JWT e geração verificados quando o proxy omite Origin, mas nunca aceita origem externa explícita',async()=>{
  const s=setup();expect((await s.call('connect-start',{confirmation:'CONECTAR BANCO'},generation,null)).status).toBe(200);
  const wrong=setup({wrongOwner:true});expect((await wrong.call('connect-start',{confirmation:'CONECTAR BANCO'},generation,null)).status).toBe(403);
  const foreign=setup();expect((await foreign.call('connect-start',{confirmation:'CONECTAR BANCO'},generation,'https://other.invalid')).status).toBe(403);
  expect(foreign.calls).toHaveLength(0);
 });
 it('registra apenas o Item novo conferido e o torna consultável sem adicionar secrets',async()=>{
  const s=setup();expect(await (await s.call('connections')).json()).toEqual({results:[]});
  const r=await s.call('connect-complete',{attemptId:attempt,itemId:fresh});
  expect(r.status).toBe(200);expect(await r.json()).toEqual({connected:true,itemId:fresh});
  const registration=s.calls.find(c=>c.url.pathname.endsWith('/bank_connect_register'))!;
  expect(registration.body).toMatchObject({p_owner:owner,p_generation:generation,p_attempt:attempt,p_item:fresh,p_created_at:'2026-12-11T15:01:00Z'});
  expect((registration.body as {p_digest:string}).p_digest).toMatch(/^[a-f0-9]{64}$/);
  expect(await (await s.call('connections')).json()).toEqual({results:[{id:fresh,name:'Conexão 1'}]});
  expect(s.calls.some(c=>c.method==='DELETE'||c.method==='PATCH'||c.url.pathname==='/v2/transactions')).toBe(false);
 });
 it('permite MeuPluggy de uso pessoal e não confunde outros conectores diretos',async()=>{
  const s=setup({personalOnly:true});
  const response=await s.call('connect-start',{confirmation:'CONECTAR BANCO'});
  expect(response.status).toBe(200);expect(await response.json()).toMatchObject({connectorIds:[200]});
  const query=s.calls.find(c=>c.url.pathname==='/connectors')!.url.searchParams;
  expect(query.has('isOpenFinance')).toBe(false);expect(query.get('sandbox')).toBe('false');
  expect((await s.call('connect-complete',{attemptId:attempt,itemId:fresh})).status).toBe(200);
 });
 it('distingue ausência de conectores de indisponibilidade do provedor',async()=>{
  const none=setup({noEligible:true}),missing=setup({listUnavailable:true});
  const a=await none.call('connect-start',{confirmation:'CONECTAR BANCO'});
  expect(a.status).toBe(503);expect(await a.json()).toMatchObject({code:'BANK_CONNECT_NO_ELIGIBLE'});
  const b=await missing.call('connect-start',{confirmation:'CONECTAR BANCO'});
  expect(b.status).toBe(502);expect(await b.json()).toMatchObject({code:'BANK_CONNECT_CONNECTORS'});
  expect([...none.calls,...missing.calls].some(c=>c.url.pathname==='/connect_token')).toBe(false);
 });
 it('bloqueia confirmação sem referência, sandbox, produto extra ou sucesso do provedor',async()=>{
  for(const opts of [{wrongReference:true},{sandbox:true},{pending:true},{extraProduct:true}]){
   const s=setup(opts);expect((await s.call('connect-complete',{attemptId:attempt,itemId:fresh})).status).toBeGreaterThanOrEqual(400);
   expect(s.calls.some(c=>c.url.pathname.endsWith('/bank_connect_register'))).toBe(false);
  }
  const s=setup({registerDenied:true});expect((await s.call('connect-complete',{attemptId:attempt,itemId:fresh})).status).toBe(409);
  expect(await (await s.call('connections')).json()).toEqual({results:[]});
 });
});
