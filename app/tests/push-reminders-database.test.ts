import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {afterAll,beforeAll,expect,it} from 'vitest';

const ownerA='a3000000-0000-4000-8000-000000000001',ownerB='a3000000-0000-4000-8000-000000000002';
const endpoint='https://fcm.googleapis.com/fcm/send/abc';
let db:PGlite;
const sql=(name:string)=>readFileSync(fileURLToPath(new URL('../../supabase/migrations/'+name,import.meta.url)),'utf8');
async function as<T>(role:string,owner:string,work:()=>Promise<T>){
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);await db.exec('set role '+role);
  try{return await work();}finally{await db.exec('reset role');}
}
beforeAll(async()=>{
  db=new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
  await db.exec(sql('20261026164923_i3_private_foundation.sql'));
  await db.exec(`create function atlas_private.guard_recovery_fence() returns trigger language plpgsql as $$ begin if tg_op='DELETE' then return old; end if; return new; end $$;`);await db.exec(sql('20261228120000_atlas_push_reminders.sql'));
  for(const owner of [ownerA,ownerB])await db.query('insert into auth.users values ($1)',[owner]);
  await db.query('insert into atlas_security.app_access values ($1,true),($2,false)',[ownerA,ownerB]);
},30_000);
afterAll(async()=>{await db?.close();});

it('só o dono ativo grava, ninguém lê a tabela e o envio é só do serviço',async()=>{
  const save=()=>db.query('select api.atlas_push_save($1,$2)',[endpoint,['2026-12-29']]);
  await expect(as('authenticated',ownerB,save)).rejects.toThrow(/Access denied/);
  await expect(as('anon',ownerA,save)).rejects.toThrow(/permission denied/);
  await as('authenticated',ownerA,save);
  for(const query of ['select * from atlas_private.push_devices',"select api.atlas_push_due('2026-12-28')"])
    await expect(as('authenticated',ownerA,()=>db.query(query))).rejects.toThrow(/permission denied/);
  await expect(as('authenticated',ownerA,()=>db.query('select api.atlas_push_save($1,$2)',['https://example.com/x',[]]))).rejects.toThrow(/check/);
  const due=(day:string)=>as('service_role','',async()=>(await db.query('select api.atlas_push_due($1)',[day])).rows.length);
  expect([await due('2026-12-27'),await due('2026-12-28'),await due('2026-12-29'),await due('2026-12-30')]).toEqual([0,1,1,0]);
  await as('service_role','',()=>db.query('select api.atlas_push_mark($1,$2,false)',[endpoint,'2026-12-28']));
  expect([await due('2026-12-28'),await due('2026-12-29')]).toEqual([0,1]);
});
