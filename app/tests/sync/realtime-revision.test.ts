import {afterAll,beforeAll,expect,it} from 'vitest';
import {sqlTestServer} from './sql-test-server';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {prepareBootstrap,commandEnvelope} from '../../src/sync/protocol';
import {legacyRecoveryFixture} from '../recovery-fixture';
import {createCategoryCommand,createDefaultCommandContext} from '../../src/application';
let s:Awaited<ReturnType<typeof sqlTestServer>>;
beforeAll(async()=>{
 s=await sqlTestServer();
 // Simulated Realtime transport; real SQL trigger/policy under PGlite, not hosted WebSocket.
 await s.db.exec(`create schema realtime;
 create table realtime.messages(topic text,extension text,payload jsonb,event text,private boolean);
 alter table realtime.messages enable row level security;
 grant usage on schema realtime to authenticated;
 grant select on realtime.messages to authenticated;
 create function realtime.topic() returns text language sql stable as $$select current_setting('atlas.synthetic.topic',true)$$;
 create function realtime.send(payload jsonb,event text,topic text,private boolean) returns void language plpgsql as $$
 begin
 if current_setting('atlas.synthetic.fail',true)='yes' then raise exception 'synthetic failure';end if;
 insert into realtime.messages values(topic,'broadcast',payload,event,private);
 end$$;`);
 await s.db.exec(readFileSync(fileURLToPath(new URL('../../../supabase/migrations/20261108010000_i3_realtime_revision_notice.sql',import.meta.url)),'utf8'));
 await s.db.exec(readFileSync(fileURLToPath(new URL('../../../supabase/migrations/20261207164357_atlas_realtime_topic_row_isolation_20261207.sql',import.meta.url)),'utf8'));
},30_000);
afterAll(async()=>{await s?.close();});
it('emite apenas revisão privada, bloqueia outro usuário e preserva commit se broadcast falhar',async()=>{
 const owner=await s.user(),other=await s.user(),source=crypto.randomUUID();
 const boot=await prepareBootstrap(legacyRecoveryFixture(source),source,owner,crypto.randomUUID());
 await s.apply(owner,boot);
 await s.db.query("select set_config('atlas.synthetic.topic',$1,false)",['atlas:revision:'+owner]);
 const read=(user:string)=>s.asUser(user,()=>s.db.query<{payload:unknown;private:boolean}>('select payload,private from realtime.messages'));
 expect((await read(owner)).rows).toEqual([{payload:{revision:'1'},private:true}]);
 expect((await read(other)).rows).toEqual([]);
 await s.db.query("insert into realtime.messages values ($1,'broadcast',$2::jsonb,'revision_changed',true)",['atlas:revision:'+other,JSON.stringify({revision:'42'})]);
 expect((await read(owner)).rows).toEqual([{payload:{revision:'1'},private:true}]);
 await s.db.query("select set_config('atlas.synthetic.topic',$1,false)",['atlas:revision:'+other]);
 expect((await read(other)).rows).toEqual([{payload:{revision:'42'},private:true}]);
 expect((await read(owner)).rows).toEqual([]);
 await s.db.query("select set_config('atlas.synthetic.topic',$1,false)",['atlas:revision:'+owner]);
 await s.db.exec("select set_config('atlas.synthetic.fail','yes',false)");
 const command=createCategoryCommand({name:'Categoria sintética',kind:'expense'},createDefaultCommandContext(owner));
 const receipt=await s.apply(owner,commandEnvelope(command.operation,'1'));
 expect(receipt.revision).toBe('2');expect((await s.pull(owner,'1')).cursor).toBe('2');
 expect((await read(owner)).rows).toHaveLength(1);
});
