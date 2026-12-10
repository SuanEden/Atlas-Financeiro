import {describe,expect,it,vi} from 'vitest';
import {createPluggyHandler} from '../../supabase/functions/atlas-pluggy/handler';

const owner='11111111-1111-4111-8111-111111111111',item='22222222-2222-4222-8222-222222222222',account='33333333-3333-4333-8333-333333333333',foreign='44444444-4444-4444-8444-444444444444';
const envBase:Record<string,string>={ATLAS_PLUGGY_OWNER_ID:owner,ATLAS_PLUGGY_ITEM_IDS:item,SUPABASE_URL:'https://synthetic.supabase.co',SUPABASE_ANON_KEY:'sb_publishable_synthetic',PLUGGY_CLIENT_ID:'test-only',PLUGGY_CLIENT_SECRET:'synthetic-secret'};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
function setup(options:{env?:Record<string,string>;user?:string;active?:boolean;claim?:boolean;claimStatus?:number;accountItem?:string;frozen?:boolean;factoryResetPending?:boolean;bankRevocationStarted?:boolean;bankRevocationItems?:unknown;bankDisabled?:boolean;generation?:string;generationItems?:unknown;deleteStatus?:number;stayAfterDelete?:boolean;itemMissing?:boolean}={}){
 const calls:{url:URL;method:string;headers:Headers;body:BodyInit|null|undefined}[]=[];let deleted=options.itemMissing===true;
 const request=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=new URL(input instanceof Request?input.url:input.toString()),method=init?.method??'GET';
  calls.push({url,method,headers:new Headers(init?.headers),body:init?.body});
  if(url.pathname==='/auth/v1/user')return json({id:options.user??owner,email_confirmed_at:'2026-01-01',identities:[{provider:'google'}]});
  if(url.pathname==='/rest/v1/rpc/i3_readiness')return options.active===false?json({},403):json({protocolVersion:1,financialSchemaVersion:4,financialWritesEnabled:false,recoveryFrozen:options.frozen??false,bankConnectionsDisabled:options.bankDisabled??false,factoryResetPending:options.factoryResetPending??options.frozen??false,bankRevocationStarted:options.bankRevocationStarted??options.frozen??false,bankRevocationItems:options.bankRevocationItems??[item]});
  if(url.pathname==='/rest/v1/rpc/i4_bank_connections')return JSON.parse(String(init?.body)).p_generation===options.generation?json(options.generationItems??[]):json({},403);
  if(url.pathname==='/rest/v1/rpc/i4_bank_claim_refresh')return json(options.claim??true,options.claimStatus??200);
  if(url.pathname==='/rest/v1/rpc/pluggy_claim_refresh')return json(options.claim??true,options.claimStatus??200);
  if(url.hostname==='api.pluggy.ai'){
   if(url.pathname==='/auth')return json({apiKey:'synthetic-upstream-key'});
   if(url.pathname==='/accounts/'+account)return json({itemId:options.accountItem??item});
   if(url.pathname==='/items/'+item){if(method==='DELETE'){const status=options.deleteStatus??200;if(status===200&&!options.stayAfterDelete)deleted=true;return json({count:status===200?1:0},status);}return deleted?json({},404):json({id:item,status:'UPDATED'});}
   return json({status:'UPDATED',results:[]});
  }
  throw new Error('Unexpected request '+url.pathname);
 });
 const env={...envBase,...options.env};
 const handler=createPluggyHandler({env:n=>env[n],fetch:request as typeof fetch});
 const call=(query:string,method='GET',headers:Record<string,string>={Authorization:'Bearer synthetic-user-token',Origin:'https://suaneden.github.io'},body?:string)=>handler(new Request('https://synthetic.supabase.co/functions/v1/atlas-pluggy?'+query,{method,headers,body:body??null}));
 return {call,calls,request,upstream:()=>calls.filter(c=>c.url.hostname==='api.pluggy.ai')};
}
describe('gateway Pluggy para GitHub Pages, sem conexões reais',()=>{
 it('rejeita origem externa, ausência de token e configuração incompleta antes de consultar o banco',async()=>{
  const s=setup();
  expect((await s.call('resource=session','GET',{Origin:'https://other.invalid'})).status).toBe(403);
  expect((await s.call('resource=session','GET',{})).status).toBe(403);
  expect(s.calls).toHaveLength(0);
  const missing=setup({env:{ATLAS_PLUGGY_ITEM_IDS:''}});
  expect((await missing.call('resource=session')).status).toBe(503);expect(missing.calls).toHaveLength(0);
 });
 it('nega outra identidade e proprietário sem acesso ativo',async()=>{
  const stranger=setup({user:foreign});expect((await stranger.call('resource=item&itemId='+item)).status).toBe(403);expect(stranger.upstream()).toHaveLength(0);
  const revoked=setup({active:false});expect((await revoked.call('resource=item&itemId='+item)).status).toBe(403);expect(revoked.upstream()).toHaveLength(0);
 });
 it('diagnóstico de sessão não chama Pluggy e usa o perfil api com JWT do usuário',async()=>{
  const s=setup();const r=await s.call('resource=session');expect(r.status).toBe(200);expect(await r.json()).toEqual({authorized:true});expect(s.upstream()).toHaveLength(0);
  const rpc=s.calls.find(c=>c.url.pathname.endsWith('/i3_readiness'))!;
  expect(rpc.headers.get('Content-Profile')).toBe('api');expect(rpc.headers.get('Authorization')).toBe('Bearer synthetic-user-token');
 });
 it('lista somente conexões configuradas após verificar o proprietário, sem consultar a Pluggy',async()=>{
  const s=setup({env:{ATLAS_PLUGGY_ITEM_NAMES:JSON.stringify({[item]:'Banco de teste'})}});
  const result=await s.call('resource=connections');expect(result.status).toBe(200);expect(await result.json()).toEqual({results:[{id:item,name:'Banco de teste'}]});expect(s.upstream()).toHaveLength(0);
  const stranger=setup({user:foreign});expect((await stranger.call('resource=connections')).status).toBe(403);expect(stranger.upstream()).toHaveLength(0);
  const malformed=setup({env:{ATLAS_PLUGGY_ITEM_NAMES:JSON.stringify({[foreign]:'Não autorizado'})}});expect((await malformed.call('resource=connections')).status).toBe(503);expect(malformed.calls).toHaveLength(0);
  const generic=setup();expect(await (await generic.call('resource=connections')).json()).toEqual({results:[{id:item,name:'Conexão 1'}]});
 });
 it('permite somente conexão autorizada e rejeita conta de outro item',async()=>{
  const s=setup();expect((await s.call('resource=item&itemId='+foreign)).status).toBe(403);expect(s.upstream()).toHaveLength(0);
  expect((await s.call('resource=item&itemId='+item)).status).toBe(200);
  const wrong=setup({accountItem:foreign});expect((await wrong.call('resource=transactions&accountId='+account)).status).toBe(403);expect(wrong.upstream().some(c=>c.url.pathname==='/v2/transactions')).toBe(false);
 });
 it('recusa continuação de outra conta, filtros duplicados e datas inválidas antes de consultar Pluggy',async()=>{
  const s=setup();
  for(const q of [
   'resource=transactions&accountId='+account+'&next='+encodeURIComponent('?accountId='+foreign+'&after=x'),
   'resource=transactions&accountId='+account+'&next='+encodeURIComponent('?accountId='+account+'&after=x&after=y'),
   'resource=transactions&accountId='+account+'&dateFrom=2026-02-30',
   'resource=transactions&accountId='+account+'&accountId='+account
  ])expect((await s.call(q)).status).toBe(400);
  expect(s.upstream()).toHaveLength(0);
  const next='?accountId='+account+'&after=a%2Bb&pageSize=100';
  expect((await s.call('resource=transactions&accountId='+account+'&next='+encodeURIComponent(next))).status).toBe(200);
  expect(s.upstream().find(c=>c.url.pathname==='/v2/transactions')?.url.searchParams.get('after')).toBe('a+b');
 });
 it('refresh desabilitado, gate ausente ou claim recusado nunca chama PATCH',async()=>{
  for(const s of [setup(),setup({env:{ATLAS_PLUGGY_REFRESH_ENABLED:'1'},claimStatus:404}),setup({env:{ATLAS_PLUGGY_REFRESH_ENABLED:'1'},claim:false})]){
   expect((await s.call('resource=refresh&itemId='+item,'POST')).status).toBeGreaterThanOrEqual(400);
   expect(s.upstream()).toHaveLength(0);
  }
 });
 it('refresh autorizado exige claim atômico anterior ao PATCH e não envia segredo ao cliente',async()=>{
  const s=setup({env:{ATLAS_PLUGGY_REFRESH_ENABLED:'1'}});
  const r=await s.call('resource=refresh&itemId='+item,'POST');expect(r.status).toBe(202);
  expect(s.calls.findIndex(c=>c.url.pathname.endsWith('/pluggy_claim_refresh'))).toBeLessThan(s.calls.findIndex(c=>c.method==='PATCH'));
  expect(await r.text()).not.toMatch(/synthetic-secret|synthetic-upstream-key/);
 });
});

it('permite preflight e consulta somente nos dois domínios aprovados',async()=>{
 const s=setup({env:{ATLAS_PLUGGY_ITEM_IDS:''}});
 for(const origin of ['https://suaneden.github.io','https://atlas-financeiro-nine.vercel.app']){
  const r=await s.call('resource=connections','OPTIONS',{Origin:origin,'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'apikey,authorization,x-client-info'});
  expect(r.status).toBe(204);expect(r.headers.get('Access-Control-Allow-Origin')).toBe(origin);expect(r.headers.get('Access-Control-Allow-Headers')).toContain('x-client-info');expect(await r.text()).toBe('');
 }
 for(const origin of ['https://other.invalid','https://atlas-financeiro-nine.vercel.app.other.invalid','https://other.vercel.app','null']){
  const r=await s.call('resource=connections','OPTIONS',{Origin:origin});
  expect(r.status).toBe(403);expect(r.headers.get('Access-Control-Allow-Origin')).toBeNull();
  expect((await s.call('resource=connections','GET',{Origin:origin,Authorization:'Bearer synthetic'})).status).toBe(403);
 }
 expect(s.calls).toHaveLength(0);
 const ok=setup();
 const r=await ok.call('resource=connections','GET',{Origin:'https://atlas-financeiro-nine.vercel.app',Authorization:'Bearer synthetic'});
 expect(r.status).toBe(200);expect(r.headers.get('Access-Control-Allow-Origin')).toBe('https://atlas-financeiro-nine.vercel.app');expect(ok.upstream()).toHaveLength(0);
 const denied=setup({user:foreign});expect((await denied.call('resource=connections','GET',{Origin:'https://atlas-financeiro-nine.vercel.app',Authorization:'Bearer synthetic'})).status).toBe(403);
});

it('normaliza espaços externos e usa chave pública legada se o mapa estiver malformado',async()=>{
 const s=setup({env:{ATLAS_PLUGGY_OWNER_ID:' '+owner+'\n',ATLAS_PLUGGY_ITEM_IDS:' '+item+' ',SUPABASE_PUBLISHABLE_KEYS:'invalid-json'}});
 expect((await s.call('resource=connections')).status).toBe(200);
});
it('registra somente um código de falha sem valores privados ou consulta ao provedor',async()=>{
 const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
 try{const s=setup({env:{ATLAS_PLUGGY_OWNER_ID:'not-a-uuid'}});expect((await s.call('resource=connections')).status).toBe(503);expect(s.calls).toHaveLength(0);expect(warn).toHaveBeenCalledWith('atlas-pluggy: configuration invalid',JSON.stringify({reason:'OWNER_FORMAT'}));}finally{warn.mockRestore();}
});
it('rejeita chaves administrativas mesmo quando estiverem na variável pública',async()=>{
 const secret=setup({env:{SUPABASE_ANON_KEY:'sb_secret_synthetic'}});expect((await secret.call('resource=connections')).status).toBe(503);expect(secret.calls).toHaveLength(0);
 const jwt='eyJhbGciOiJIUzI1NiJ9.'+btoa(JSON.stringify({role:'service_role'})).replace(/=+$/,'')+'.synthetic';const legacy=setup({env:{SUPABASE_ANON_KEY:jwt}});expect((await legacy.call('resource=connections')).status).toBe(503);expect(legacy.calls).toHaveLength(0);
});

const disconnectHeaders={Authorization:'Bearer synthetic-user-token',Origin:'https://suaneden.github.io','Content-Type':'application/json'};
const disconnectBody=JSON.stringify({confirmation:'DESCONECTAR TODOS OS BANCOS'});
it('não desconecta sem freeze administrativo, confirmação explícita e proprietário autorizado',async()=>{
 for(const [s,body] of [[setup(),disconnectBody],[setup({frozen:true,factoryResetPending:false}),disconnectBody],[setup({frozen:true,bankRevocationStarted:false}),disconnectBody],[setup({frozen:true,user:foreign}),disconnectBody],[setup({frozen:true}),'{}']] as const){
  expect((await s.call('resource=disconnect-all','POST',disconnectHeaders,body)).status).toBeGreaterThanOrEqual(400);
  expect(s.upstream()).toHaveLength(0);
 }
 const frozen=setup({frozen:true});
 expect((await frozen.call('resource=disconnect-all&itemId='+foreign,'POST',disconnectHeaders,disconnectBody)).status).toBe(400);
 expect(frozen.upstream()).toHaveLength(0);
});
it('bloqueia consultas e atualização de conexões antigas durante freeze ou após desativação',async()=>{
 for(const s of [setup({frozen:true}),setup({bankDisabled:true})]){
  expect(await (await s.call('resource=connections')).json()).toEqual({results:[]});
  expect((await s.call('resource=item&itemId='+item)).status).toBe(403);
  expect((await s.call('resource=transactions&accountId='+account)).status).toBe(403);
  expect((await s.call('resource=refresh&itemId='+item,'POST')).status).toBe(403);
  expect(s.upstream()).toHaveLength(0);
 }
});
it('revoga item configurado no provedor, comprova ausência e é idempotente',async()=>{
 const s=setup({frozen:true});
 const r=await s.call('resource=disconnect-all','POST',disconnectHeaders,disconnectBody);
 expect(r.status).toBe(200);expect(await r.json()).toEqual({disconnected:true,verified:1,unconfirmed:0,total:1});
 expect(s.upstream().filter(c=>c.url.pathname==='/items/'+item).map(c=>c.method)).toEqual(['GET','DELETE','GET']);
 const second=await s.call('resource=disconnect-all','POST',disconnectHeaders,disconnectBody);
 expect(second.status).toBe(200);expect(s.upstream().filter(c=>c.method==='DELETE')).toHaveLength(1);
});
it('não confirma desconexão se o provedor falha ou continua entregando item',async()=>{
 for(const s of [setup({frozen:true,deleteStatus:500}),setup({frozen:true,stayAfterDelete:true})]){
  const r=await s.call('resource=disconnect-all','POST',disconnectHeaders,disconnectBody);
  expect(r.status).toBe(502);expect(await r.json()).toEqual({disconnected:false,verified:0,unconfirmed:1,total:1});
 }
});

it('rejeita inventário de revogação divergente antes de acessar o provedor',async()=>{
 const s=setup({frozen:true,bankRevocationItems:[foreign]});
 expect((await s.call('resource=disconnect-all','POST',disconnectHeaders,disconnectBody)).status).toBe(409);
 expect(s.upstream()).toHaveLength(0);
});
it('nova geração só lista conexões com consentimento novo e não reabilita secrets antigos',async()=>{
 const generation='55555555-5555-4555-8555-555555555555',fresh='66666666-6666-4666-8666-666666666666';
 const s=setup({frozen:true,bankDisabled:true,factoryResetPending:false,generation,generationItems:[fresh],env:{ATLAS_PLUGGY_ITEM_IDS:item+','+fresh}});
 expect(await (await s.call('resource=connections')).json()).toEqual({results:[]});
 expect((await s.call('resource=connections&generation='+foreign)).status).toBe(403);
 expect(await (await s.call('resource=connections&generation='+generation)).json()).toEqual({results:[{id:fresh,name:'Conexão 2'}]});
 expect((await s.call('resource=item&itemId='+item+'&generation='+generation)).status).toBe(403);
 expect((await s.call('resource=transactions&accountId='+account+'&generation='+generation)).status).toBe(403);
 expect((await s.call('resource=disconnect-all&generation='+generation,'POST',disconnectHeaders,disconnectBody)).status).toBe(400);
 const empty=setup({frozen:true,bankDisabled:true,factoryResetPending:false,generation,generationItems:[]});
 expect(await (await empty.call('resource=connections&generation='+generation)).json()).toEqual({results:[]});
});
