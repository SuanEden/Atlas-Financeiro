import { describe, expect, it, vi } from 'vitest';
import { adapterFromClient, mapRemoteError, readRemoteConfig, resolveBankGateway } from './supabase-adapter';
import { consumeAuthReturn } from './callback';
import type { SyncEnvelope } from '../sync/protocol';
import {emptyPlan} from '../planning/model';

function sdk() {
  const user={id:crypto.randomUUID(),is_anonymous:false,identities:[{provider:'google'}]};
  const rpc=vi.fn(async()=>({data:{protocolVersion:1,financialWritesEnabled:false,financialSchemaVersion:3},error:null}));
  const client={schema:vi.fn(()=>({rpc})),auth:{
    getUser:vi.fn(async()=>({data:{user},error:null})),
    getSession:vi.fn(async()=>({data:{session:{user,expires_at:2000}},error:null})),
    signInWithOAuth:vi.fn(async()=>({error:null})),exchangeCodeForSession:vi.fn(async()=>({error:null})),signOut:vi.fn(async()=>({error:null})),
    onAuthStateChange:vi.fn((_callback:(event:string,session:{user:{id:string}}|null)=>void)=>({data:{subscription:{unsubscribe:vi.fn()}}})),
  }};
  const clear=vi.fn();const adapter=adapterFromClient(client as unknown as Parameters<typeof adapterFromClient>[0],'http://127.0.0.1:5173',clear);
  return {client,user,rpc,clear,...adapter};
}
describe('fronteira Auth local sem acesso a serviços',()=>{
  it('modo remoto precisa ser explícito; não aceita chave administrativa ou origem divergente',()=>{
    expect(readRemoteConfig({})).toBeUndefined();
    expect(readRemoteConfig({VITE_ATLAS_REMOTE_MODE:'disabled'})).toBeUndefined();
    const env={VITE_ATLAS_REMOTE_MODE:'integration',VITE_SUPABASE_URL:'https://synthetic.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_synthetic123456'};
    expect(readRemoteConfig(env)?.serverId).toBe('synthetic.supabase.co');
    for(const url of ['http://synthetic.supabase.co','https://synthetic.supabase.co/other','https://synthetic.supabase.co.evil.test','https://user@synthetic.supabase.co'])expect(()=>readRemoteConfig({...env,VITE_SUPABASE_URL:url})).toThrow();
    expect(()=>readRemoteConfig({...env,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_secret_synthetic123456'})).toThrow(/publicável/);
  });
  it('verifica usuário no servidor, identidade Google e readiness antes de conceder sessão',async()=>{
    const f=sdk();expect(await f.auth.verify()).toEqual({userId:f.user.id,expiresAt:2000000,writesEnabled:false,financialSchemaVersion:3});
    expect(f.client.auth.getUser).toHaveBeenCalledOnce();expect(f.rpc).toHaveBeenCalledWith('i3_readiness',{});
    f.user.identities=[];await expect(f.auth.verify()).rejects.toMatchObject({reason:'access_denied'});
  });
  it('usa endpoints versionados para o histórico de obrigações e cartões',async()=>{
    const f=sdk(),card={id:'a3000000-0000-4000-8000-000000000001',kind:'card',name:'Cartão sintético',limitCents:'100000',closingDay:20,dueDay:5};
    f.rpc.mockResolvedValueOnce({data:[card],error:null} as never);
    expect(await f.auth.readLiabilities!()).toEqual([card]);
    expect(f.rpc).toHaveBeenLastCalledWith('liability_list_v2',{});
    f.rpc.mockResolvedValueOnce({data:[card],error:null} as never);
    expect(await f.auth.appendLiabilities!([card as never])).toEqual([card]);
    expect(f.rpc).toHaveBeenLastCalledWith('liability_append_v2',{p_history:[card]});
  });
  it('valida identidade e usa compare-and-swap para planejamento pessoal',async()=>{
    const f=sdk(),document=emptyPlan(f.user.id);
    f.rpc.mockResolvedValueOnce({data:{revision:0,document:null},error:null} as never);
    expect(await f.auth.readPlanning!()).toEqual({revision:0,document:null});
    expect(f.rpc).toHaveBeenLastCalledWith('planning_read',{});
    f.rpc.mockResolvedValueOnce({data:{revision:1,document,applied:true},error:null} as never);
    expect(await f.auth.writePlanning!(0,document)).toEqual({revision:1,document,applied:true});
    expect(f.rpc).toHaveBeenLastCalledWith('planning_compare_swap',{p_expected_revision:0,p_document:document});
  });
  it('usa RPCs versionados para ler e anexar snapshots auxiliares',async()=>{
    const f=sdk(),snapshot={revision:'1',operationId:crypto.randomUUID(),payload:[],recordedAt:'2026-12-04T12:00:00.000Z'};
    f.rpc.mockResolvedValueOnce({data:snapshot,error:null} as never);
    expect(await f.auth.readAuxiliarySnapshot!('asset_positions')).toEqual(snapshot);
    expect(f.rpc).toHaveBeenLastCalledWith('auxiliary_snapshot_list',{p_module:'asset_positions'});
    const operationId=crypto.randomUUID();
    f.rpc.mockResolvedValueOnce({data:snapshot,error:null} as never);
    expect(await f.auth.appendAuxiliarySnapshot!('card_payment_links','0',operationId,[])).toEqual(snapshot);
    expect(f.rpc).toHaveBeenLastCalledWith('auxiliary_snapshot_append',{p_module:'card_payment_links',p_expected_revision:'0',p_operation_id:operationId,p_payload:[]});
  });
  it('recusa snapshot remoto com revisão ou metadados inválidos',async()=>{
    const f=sdk();f.rpc.mockResolvedValueOnce({data:{revision:'NaN',operationId:'op',payload:[],recordedAt:'2026-12-04T12:00:00.000Z'},error:null} as never);
    await expect(f.auth.readAuxiliarySnapshot!('asset_positions')).rejects.toThrow(/Revisão remota inválida/);
  });
  it('sessão que troca de proprietário durante verificação é recusada',async()=>{
    const f=sdk();f.client.auth.getSession.mockResolvedValue({data:{session:{user:{...f.user,id:crypto.randomUUID()},expires_at:2000}},error:null});
    await expect(f.auth.verify()).rejects.toMatchObject({reason:'login_required'});
  });
  it.each([0,2])('protocolo incompatível %i é recusado antes de chamar a API',async protocolVersion=>{
    const f=sdk();await expect(f.transport.apply({protocolVersion} as unknown as SyncEnvelope)).rejects.toThrow();
    expect(f.rpc).not.toHaveBeenCalled();
  });
  it('login usa somente Google e callback exato; falha de signout ainda limpa sessão local',async()=>{
    const f=sdk();await f.auth.login();
    expect(f.client.auth.signInWithOAuth).toHaveBeenCalledWith({provider:'google',options:{redirectTo:'http://127.0.0.1:5173/auth/callback',queryParams:{prompt:'select_account'}}});
    f.client.auth.signOut.mockRejectedValue(new Error('Synthetic offline'));await expect(f.auth.logout()).rejects.toThrow();expect(f.clear).toHaveBeenCalledOnce();
    expect(f.client.auth.signOut).toHaveBeenCalledWith({scope:'local'});
  });
  it('ignora INITIAL_SESSION e propaga renovação e saída',async()=>{
    vi.useFakeTimers();
    try {
      const f=sdk();const changed=vi.fn();const dispose=f.auth.onChange(changed);
      const callback=f.client.auth.onAuthStateChange.mock.calls[0]![0];
      callback('INITIAL_SESSION',{user:f.user});await vi.runAllTimersAsync();expect(changed).not.toHaveBeenCalled();
      callback('TOKEN_REFRESHED',{user:f.user});await vi.runAllTimersAsync();expect(changed).toHaveBeenLastCalledWith(f.user.id);
      callback('SIGNED_OUT',null);await vi.runAllTimersAsync();expect(changed).toHaveBeenLastCalledWith(undefined);
      dispose();
    } finally {vi.useRealTimers();}
  });
  it('retorno é consumido uma vez e URL limpa antes de qualquer troca assíncrona',()=>{
    const replace=vi.fn();expect(consumeAuthReturn('https://synthetic.test/auth/callback?code=synthetic',replace)).toEqual({kind:'code',code:'synthetic'});expect(replace).toHaveBeenCalledWith('/');
    for(const path of ['?code=a&code=b','?error=cancelled','?code=a#access_token=synthetic',''])expect(consumeAuthReturn(`https://synthetic.test/auth/callback${path}`,replace)).toEqual({kind:'error'});
    expect(consumeAuthReturn('https://synthetic.test/',replace)).toEqual({kind:'none'});
  });
  it.each([[401,'login_required'],[403,'access_denied'],[409,'conflict'],[402,'quota'],[429,'quota'],[503,'retry_later'],[0,'offline']] as const)('erro %i é sanitizado e preserva significado %s',(status,reason)=>{
    const error=mapRemoteError({status,message:'synthetic private payload must stay hidden'});
    expect(error.reason).toBe(reason);expect(error.message).not.toContain('payload');
  });
});

describe('Realtime privado opt-in',()=>{
 it('assina apenas a identidade da sessão, aceita somente revisões e ignora eventos após encerrar',async()=>{
  const f=sdk(),token='synthetic-session';
  const callbacks:{event?:(value:{payload:unknown})=>void;status?:(value:string)=>void}={};
  const channel={on:vi.fn((_type:string,_filter:object,callback:(value:{payload:unknown})=>void)=>{callbacks.event=callback;return channel;}),subscribe:vi.fn((callback:(value:string)=>void)=>{callbacks.status=callback;return channel;})};
  const client={...f.client,auth:{...f.client.auth,getSession:vi.fn(async()=>({data:{session:{user:f.user,access_token:token}},error:null}))},realtime:{setAuth:vi.fn(async()=>{})},channel:vi.fn(()=>channel),removeChannel:vi.fn(async()=>{})};
  const adapter=adapterFromClient(client as unknown as Parameters<typeof adapterFromClient>[0],'https://staging.example.invalid',()=>{},'/api/pluggy',undefined,false,true);
  const hint=vi.fn();
  const stopWrong=adapter.transport.watchRevisions!(crypto.randomUUID(),hint);
  await Promise.resolve();stopWrong();expect(client.channel).not.toHaveBeenCalled();
  const stop=adapter.transport.watchRevisions!(f.user.id,hint);
  await vi.waitFor(()=>expect(client.channel).toHaveBeenCalledWith('atlas:revision:'+f.user.id,{config:{private:true}}));
  expect(client.realtime.setAuth).toHaveBeenCalledWith(token);
  callbacks.status?.('SUBSCRIBED');
  callbacks.event?.({payload:{revision:'12'}});
  callbacks.event?.({payload:{revision:'invalid'}});
  expect(hint).toHaveBeenCalledTimes(2);
  stop();callbacks.event?.({payload:{revision:'13'}});
  expect(hint).toHaveBeenCalledTimes(2);expect(client.removeChannel).toHaveBeenCalledWith(channel);
  expect(f.transport.watchRevisions).toBeUndefined();
 });
});

it('valida estado de recuperação e não trata bloqueio temporário como revogação da conta',async()=>{
 const f=sdk();
 f.rpc.mockResolvedValueOnce({data:{protocolVersion:1,financialWritesEnabled:false,financialSchemaVersion:4,recoveryFrozen:true},error:null} as never);
 expect(await f.auth.verify()).toMatchObject({writesEnabled:false,recoveryFrozen:true});
 for(const recoveryFrozen of ['true',true]){
  f.rpc.mockResolvedValueOnce({data:{protocolVersion:1,financialWritesEnabled:true,financialSchemaVersion:4,recoveryFrozen},error:null} as never);
  await expect(f.auth.verify()).rejects.toMatchObject({reason:'access_denied'});
 }
 expect(mapRemoteError({code:'42501',message:'RECOVERY_WRITE_FROZEN'}).reason).toBe('retry_later');
});

it('CDC opt-in escuta somente INSERT/UPDATE do cabeçalho do proprietário; evento é apenas aviso',async()=>{
 const f=sdk(),token='synthetic-cdc-session';
 const subscriptions:{type:string;filter:Record<string,unknown>;callback:(value:{new:Record<string,unknown>})=>void}[]=[];
 let status:((value:string)=>void)|undefined;
 const channel={on:vi.fn((type:string,filter:Record<string,unknown>,callback:(value:{new:Record<string,unknown>})=>void)=>{subscriptions.push({type,filter,callback});return channel;}),subscribe:vi.fn((callback:(value:string)=>void)=>{status=callback;return channel;})};
 const client={...f.client,auth:{...f.client.auth,getSession:vi.fn(async()=>({data:{session:{user:f.user,access_token:token}},error:null}))},realtime:{setAuth:vi.fn(async()=>{})},channel:vi.fn(()=>channel),removeChannel:vi.fn(async()=>{})};
 const adapter=adapterFromClient(client as unknown as Parameters<typeof adapterFromClient>[0],'https://staging.example.invalid',()=>{},'/api/pluggy',undefined,false,true,'postgres_changes');
 const hint=vi.fn();
 const wrong=adapter.transport.watchRevisions!(crypto.randomUUID(),hint);
 await Promise.resolve();wrong();expect(client.channel).not.toHaveBeenCalled();
 const stop=adapter.transport.watchRevisions!(f.user.id,hint);
 await vi.waitFor(()=>expect(subscriptions).toHaveLength(2));
 expect(client.realtime.setAuth).toHaveBeenCalledWith(token);
 expect(subscriptions.map(({type,filter})=>({type,filter}))).toEqual(['INSERT','UPDATE'].map(event=>({type:'postgres_changes',filter:{schema:'atlas_private',table:'sync_heads',filter:'user_id=eq.'+f.user.id,event}})));
 status?.('SUBSCRIBED');
 subscriptions[0]!.callback({new:{user_id:f.user.id,revision:1}});
 subscriptions[1]!.callback({new:{user_id:f.user.id,revision:'2'}});
 subscriptions[1]!.callback({new:{user_id:crypto.randomUUID(),revision:'3'}});
 subscriptions[1]!.callback({new:{user_id:f.user.id,revision:'bad'}});
 subscriptions[1]!.callback({new:{user_id:f.user.id,revision:NaN}});
 expect(hint).toHaveBeenCalledTimes(3);expect(f.rpc).not.toHaveBeenCalled();
 stop();subscriptions[1]!.callback({new:{user_id:f.user.id,revision:4}});
 expect(hint).toHaveBeenCalledTimes(3);expect(client.removeChannel).toHaveBeenCalledWith(channel);
});

describe('consulta bancária com recuperação limitada de sessão',()=>{
 it('renova uma única vez em HTTP 401, sem trocar de proprietário',async()=>{
  const user={id:crypto.randomUUID()},getSession=vi.fn(async()=>({data:{session:{user,access_token:'synthetic-old'}},error:null})),refreshSession=vi.fn(async()=>({data:{session:{user,access_token:'synthetic-new'}},error:null}));
  const client={auth:{getSession,refreshSession}} as unknown as Parameters<typeof adapterFromClient>[0];
  const {auth}=adapterFromClient(client,'https://synthetic.example.invalid',()=>{},'https://synthetic.supabase.co/functions/v1/atlas-pluggy','sb_publishable_synthetic');
  const fetchMock=vi.fn().mockResolvedValueOnce(new Response('{}',{status:401})).mockResolvedValueOnce(new Response(JSON.stringify({results:[]})));vi.stubGlobal('fetch',fetchMock);
  try{expect(await auth.readBank!('connections')).toEqual({results:[]});expect(refreshSession).toHaveBeenCalledOnce();expect(fetchMock).toHaveBeenCalledTimes(2);expect(fetchMock.mock.calls[1]![1].headers.Authorization).toBe('Bearer synthetic-new');}finally{vi.unstubAllGlobals();}
 });
 it('não reenvia uma consulta após a troca de usuário e não expõe erros de rede brutos',async()=>{
  const user={id:crypto.randomUUID()},client={auth:{getSession:vi.fn(async()=>({data:{session:{user,access_token:'synthetic-old'}},error:null})),refreshSession:vi.fn(async()=>({data:{session:{user:{id:crypto.randomUUID()},access_token:'synthetic-foreign'}},error:null}))}} as unknown as Parameters<typeof adapterFromClient>[0];
  const {auth}=adapterFromClient(client,'https://synthetic.example.invalid');const fetchMock=vi.fn().mockResolvedValueOnce(new Response('{}',{status:401}));vi.stubGlobal('fetch',fetchMock);
  try{await expect(auth.readBank!('connections')).rejects.toThrow(/HTTP 401/);expect(fetchMock).toHaveBeenCalledOnce();fetchMock.mockRejectedValueOnce(new Error('synthetic secret URL'));await expect(auth.readBank!('connections')).rejects.toThrow(/alcançar o gateway/);}finally{vi.unstubAllGlobals();}
 });
});

describe('roteamento bancário independente do endereço OAuth',()=>{
  const production={url:'https://zxancpaardzuqyyikwio.supabase.co',serverId:'zxancpaardzuqyyikwio.supabase.co',publishableKey:'sb_publishable_synthetic123456'};
  const staging={url:'https://synthetic.supabase.co',serverId:'synthetic.supabase.co',publishableKey:production.publishableKey};
  it('produção nunca cai no proxy legado, inclusive com origem alternativa',()=>{
    for(const origin of ['https://suaneden.github.io','https://legacy.example.invalid','http://127.0.0.1:5173']){
      expect(resolveBankGateway(production,origin)).toEqual({endpoint:production.url+'/functions/v1/atlas-pluggy',publishableKey:production.publishableKey});
    }
    expect(resolveBankGateway(staging,'https://suaneden.github.io').endpoint).toBe(staging.url+'/functions/v1/atlas-pluggy');
    expect(resolveBankGateway(staging,'http://127.0.0.1:5173')).toEqual({endpoint:'/api/pluggy'});
  });
  it('recusa servidor divergente e chave administrativa',()=>{
    expect(()=>resolveBankGateway({...production,url:'https://evil.example.invalid'},'https://suaneden.github.io')).toThrow();
    expect(()=>resolveBankGateway({...production,publishableKey:'sb_secret_synthetic123456'},'https://suaneden.github.io')).toThrow();
  });
  it('consultas de produção usam somente o gateway absoluto com a chave publicável',async()=>{
    const f=sdk(),user=f.user;
    const client={...f.client,auth:{...f.client.auth,getSession:vi.fn(async()=>({data:{session:{user,access_token:'synthetic-user-token'}},error:null}))}} as unknown as Parameters<typeof adapterFromClient>[0];
    const g=resolveBankGateway(production,'https://legacy.example.invalid');
    const {auth}=adapterFromClient(client,'https://legacy.example.invalid',()=>{},g.endpoint,g.publishableKey);
    const mock=vi.fn().mockResolvedValue(new Response(JSON.stringify({results:[]})));
    vi.stubGlobal('fetch',mock);
    try{
      await auth.readBank!('connections');
      expect(mock).toHaveBeenCalledTimes(1);
      expect(mock.mock.calls[0]![0]).toBe(production.url+'/functions/v1/atlas-pluggy?resource=connections');
      expect(mock.mock.calls[0]![1].headers).toEqual({Authorization:'Bearer synthetic-user-token',apikey:production.publishableKey});
    }finally{vi.unstubAllGlobals();}
  });
});

it('distingue configuração do gateway de indisponibilidade temporária sem mostrar detalhes internos',async()=>{
 const user={id:crypto.randomUUID()},client={auth:{getSession:vi.fn(async()=>({data:{session:{user,access_token:'synthetic-token'}},error:null}))}} as unknown as Parameters<typeof adapterFromClient>[0];
 const {auth}=adapterFromClient(client,'https://synthetic.example.invalid');const fetchMock=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({code:'BANK_CONFIG_INVALID',error:'private-detail'}),{status:503})).mockResolvedValueOnce(new Response('{}',{status:503}));vi.stubGlobal('fetch',fetchMock);
 try{await expect(auth.readBank!('connections')).rejects.toThrow(/Configuração bancária incompleta/);await expect(auth.readBank!('connections')).rejects.toThrow(/temporariamente indisponível/);expect(fetchMock).toHaveBeenCalledTimes(2);}finally{vi.unstubAllGlobals();}
});

it('valida geração reservada somente em uma resposta congelada',async()=>{
 const f=sdk(),generation=crypto.randomUUID();
 const frozen={protocolVersion:1,financialWritesEnabled:false,financialSchemaVersion:4,recoveryFrozen:true,stagedFactoryGeneration:generation};
 f.rpc.mockResolvedValueOnce({data:frozen,error:null} as never);
 expect(await f.auth.verify()).toMatchObject({stagedFactoryGeneration:generation,recoveryFrozen:true,writesEnabled:false});
 for(const data of [{...frozen,recoveryFrozen:false},{...frozen,financialWritesEnabled:true},{...frozen,stagedFactoryGeneration:'invalid'}]){
  f.rpc.mockResolvedValueOnce({data,error:null} as never);await expect(f.auth.verify()).rejects.toMatchObject({reason:'access_denied'});
 }
});

it('vincula os RPCs a uma geração imutável sem redirecionar o cliente legado',async()=>{
 const f=sdk(),generation=crypto.randomUUID(),binding={owner:f.user.id,generation};
 const scoped=f.auth.bindFactoryGeneration!(binding);
 binding.generation=crypto.randomUUID();binding.owner=crypto.randomUUID();
 const snapshot={generation,active:true,writesEnabled:true};
 f.rpc.mockResolvedValueOnce({data:snapshot,error:null} as never);
 expect(await scoped.auth.factoryGenerationStatus!()).toEqual(snapshot);
 f.rpc.mockResolvedValueOnce({data:[],error:null} as never);
 expect(await scoped.auth.readBudgets!()).toEqual([]);
 expect(f.rpc).toHaveBeenLastCalledWith('i4_budget_list',{p_generation:generation});
 f.rpc.mockResolvedValueOnce({data:[],error:null} as never);
 expect(await f.auth.readBudgets!()).toEqual([]);
 expect(f.rpc).toHaveBeenLastCalledWith('budget_list',{});
 f.rpc.mockResolvedValueOnce({data:{revision:0,document:null},error:null} as never);
 await scoped.auth.readPlanning!();expect(f.rpc).toHaveBeenLastCalledWith('i4_planning_read',{p_generation:generation});
 f.rpc.mockResolvedValueOnce({data:[],error:null} as never);
 await scoped.auth.readLiabilities!();expect(f.rpc).toHaveBeenLastCalledWith('i4_liability_list',{p_generation:generation});
 f.rpc.mockResolvedValueOnce({data:[],error:null} as never);
 await scoped.auth.readBankReconciliations!();expect(f.rpc).toHaveBeenLastCalledWith('i4_bank_reconciliation_list',{p_generation:generation});
 f.rpc.mockResolvedValueOnce({data:null,error:null} as never);
 await scoped.auth.readAuxiliarySnapshot!('asset_positions');expect(f.rpc).toHaveBeenLastCalledWith('i4_auxiliary_snapshot_list',{p_module:'asset_positions',p_generation:generation});
 f.rpc.mockResolvedValueOnce({data:{protocolVersion:1,userId:f.user.id,after:'0',through:'0',cursor:'0',batches:[]},error:null} as never);
 await scoped.transport.pull('0',null);expect(f.rpc).toHaveBeenLastCalledWith('i4_pull',{p_after:'0',p_through:null,p_limit:10,p_generation:generation});
 expect(()=>scoped.auth.bindFactoryGeneration!({owner:f.user.id,generation})).toThrow();
 f.client.auth.getSession.mockResolvedValue({data:{session:{user:{...f.user,id:crypto.randomUUID()},expires_at:2000}},error:null});
 const before=f.rpc.mock.calls.length;
 await expect(scoped.auth.readBudgets!()).rejects.toMatchObject({reason:'login_required'});
 expect(f.rpc.mock.calls.length).toBe(before);
});
