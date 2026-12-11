import 'fake-indexeddb/auto';
import {afterAll,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {RemoteController} from '../../src/remote/controller';
import type {AuthPort,FactoryGenerationStatus} from '../../src/auth/supabase-adapter';
import type {ChangePage,Receipt,SyncEnvelope} from '../../src/sync/protocol';
import {prepareBootstrap} from '../../src/sync/protocol';
import {legacyRecoveryFixture} from '../recovery-fixture';
import {createCategoryCommand,createDefaultCommandContext} from '../../src/application';
import {sqlTestServer} from './sql-test-server';

function storage():Storage{const m=new Map<string,string>();return {get length(){return m.size;},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>{m.set(k,v);},removeItem:k=>{m.delete(k);},clear:()=>m.clear()};}
let s:Awaited<ReturnType<typeof sqlTestServer>>|undefined;
const controllers:RemoteController[]=[];
afterAll(async()=>{controllers.forEach(c=>c.dispose());await s?.close();});
it('dois dispositivos recebem a geração ativa por i4, conservando as cópias anteriores congeladas',async()=>{
 const server=s=await sqlTestServer();
 await server.db.exec(readFileSync(new URL('../../../supabase/admin/factory_reset_purge_candidate.sql',import.meta.url),'utf8'));
 const owner=await server.user(),source=crypto.randomUUID(),fence=crypto.randomUUID();
 await server.apply(owner,await prepareBootstrap(legacyRecoveryFixture(source),source,owner,crypto.randomUUID()));
 const rpc=async<T>(query:string,args:unknown[]=[])=>server.asUser(owner,async()=>(await server.db.query<{r:T}>(query,args)).rows[0]!.r);
 const common={login:async()=>{},logout:async()=>{},callback:async()=>{},onChange:()=>()=>{}};
 const status=()=>rpc<FactoryGenerationStatus>('select api.i4_generation_status() r');
 const auth:AuthPort={...common,factoryGenerationStatus:status,
  verify:async()=>{const r=await rpc<{financialWritesEnabled:boolean;recoveryFrozen:boolean;stagedFactoryGeneration:string|null}>('select api.i3_readiness() r');return {userId:owner,expiresAt:2000,writesEnabled:r.financialWritesEnabled,financialSchemaVersion:4,recoveryFrozen:r.recoveryFrozen,stagedFactoryGeneration:r.stagedFactoryGeneration};},
  bindFactoryGeneration:binding=>({auth:{...common,verify:async()=>{const r=await status();if(!r.active||r.generation!==binding.generation)throw new Error('generation inactive');return {userId:owner,expiresAt:2000,writesEnabled:r.writesEnabled,financialSchemaVersion:4,recoveryFrozen:false,activeFactoryGeneration:binding.generation};}},
   transport:{apply:(e:SyncEnvelope)=>rpc<Receipt>('select api.i4_apply($1,$2::jsonb) r',[binding.generation,JSON.stringify(e)]),pull:(after,through)=>rpc<ChangePage>('select api.i4_pull($1,$2,$3,10) r',[binding.generation,after,through])}})
 };
 const make=(device:string)=>{const c=new RemoteController('synthetic-factory',auth,{apply:e=>server.apply(owner,e),pull:(a,t)=>server.pull(owner,a,t)},storage(),{read:async()=>({ownerId:source,state:legacyRecoveryFixture(source)})},device,()=>1000,true);controllers.push(c);return c;};
 const first=make('first'),second=make('second');
 await first.start();await second.start();
 const old1=first.getSnapshot().store!,old2=second.getSnapshot().store!,before1=await old1.read(),before2=await old2.read();
 expect(before1.confirmed.accounts.length).toBeGreaterThan(0);expect(before2.confirmed.accounts.length).toBeGreaterThan(0);
 await server.db.query('select atlas_private.factory_reset_prepare($1,$2,$3,1)',[owner,fence,'a'.repeat(64)]);
 await server.db.query("select atlas_private.factory_reset_begin_bank_revocation($1,$2,'{}'::uuid[])",[owner,fence]);
 await server.db.query('select atlas_private.factory_reset_confirm_bank_revocation($1,$2,0,0)',[owner,fence]);
 await server.db.query('select atlas_private.factory_reset_purge($1,$2)',[owner,fence]);
 const ready=await rpc<{stagedFactoryGeneration:string}>('select api.i3_readiness() r'),generation=ready.stagedFactoryGeneration;
 await rpc('select api.i4_initialize_empty($1,$2) r',[generation,'INICIAR UMA BASE VAZIA']);
 await first.verify();await second.verify();
 expect(await first.inspectFactoryWorkspace()).toBe('reserved');
 expect(await second.inspectFactoryWorkspace()).toBe('reserved');
 expect(await first.openFactoryWorkspace()).toBeNull();
 expect(await second.openFactoryWorkspace()).toBeNull();
 await server.db.query('select atlas_private.factory_activate_generation($1,$2,$3)',[owner,generation,'CLIENTES ISOLADOS E BASE VAZIA HOMOLOGADOS']);
 expect(await first.inspectFactoryWorkspace()).toBe('active');
 expect(await second.inspectFactoryWorkspace()).toBe('active');
 const child1=await first.openFactoryWorkspace(),child2=await second.openFactoryWorkspace();
 if(!child1||!child2)throw new Error('Não foi possível abrir a geração de teste.');
 controllers.push(child1,child2);
 const fresh1=child1.getSnapshot().store!,fresh2=child2.getSnapshot().store!;
 expect(fresh1.name).not.toBe(fresh2.name);expect(fresh1.name).not.toBe(old1.name);
 expect(child1.serverId).toBe('factory-'+generation+'.synthetic-factory');
 expect((await fresh1.read()).confirmed.accounts).toEqual([]);expect((await fresh2.read()).confirmed.categories).toEqual([]);
 expect(await first.sync()).toBe('retry_later');expect(await second.sync()).toBe('retry_later');
 await expect(child1.previewLocalSource()).rejects.toThrow();await expect(child1.associateEmpty()).rejects.toThrow();await expect(child1.recoverBackup('{}')).rejects.toThrow();await expect(child1.importBackupOperations('{}')).rejects.toThrow();
 await child1.enqueue(createCategoryCommand({name:'Categoria nova',kind:'expense'},createDefaultCommandContext(owner)));await child1.sync();await child2.sync();
 expect((await fresh2.read()).confirmed.categories.map(c=>c.name)).toEqual(['Categoria nova']);
 expect(await old1.read()).toEqual(before1);expect(await old2.read()).toEqual(before2);
},30_000);
