import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {sqlTestServer} from './sql-test-server';
import type {BootstrapEnvelope,CommandEnvelope} from '../../src/sync/protocol';
let server:Awaited<ReturnType<typeof sqlTestServer>>;
beforeAll(async()=>{
 server=await sqlTestServer();
 await server.db.exec(readFileSync(new URL('../../../scripts/sql/nexo-account-delete-draft.sql',import.meta.url),'utf8'));
},30000);
afterAll(async()=>{await server?.close();});
describe('draft terminal account deletion',()=>{
 it('preserves the account, rejects direct deletion of active account and prevents restoration after deletion',async()=>{
  const owner=await server.user(),id=crypto.randomUUID();
  const account={id,userId:owner,name:'Conta sintética',kind:'checking',availability:'free'};
  const bootstrap:BootstrapEnvelope={protocolVersion:1,operationId:crypto.randomUUID(),userId:owner,baseRevision:'0',kind:'bootstrap',source:{ownerId:owner,digest:'a'.repeat(64)},data:{schemaVersion:4,userId:owner,accounts:[account],categories:[],events:[],settlements:[],postings:[],accountReconciliations:[],entityLifecycles:[]},coveredOperations:[]};
  await server.apply(owner,bootstrap);
  function manage(version:number,nextState:'active'|'archived'|'deleted',baseRevision:string):CommandEnvelope{
   const operationId=crypto.randomUUID();
   return {protocolVersion:1,operationId,userId:owner,baseRevision,kind:'manage_entity',operation:{id:operationId,userId:owner,kind:'manage_entity',createdAt:'2026-12-08T12:00:00.000Z',payload:{schemaVersion:1,userId:owner,lifecycleChange:{entity:'account',entityId:id,expectedVersion:version,nextState,metadata:{name:account.name,kind:account.kind,availability:account.availability}}}}};
  }
  await expect(server.apply(owner,manage(0,'deleted','1'))).rejects.toThrow(/Only archived accounts/);
  await server.apply(owner,manage(0,'archived','1'));
  const deleted=manage(1,'deleted','2');await server.apply(owner,deleted);
  expect((await server.apply(owner,deleted)).revision).toBe('3');
  await expect(server.apply(owner,manage(2,'active','3'))).rejects.toThrow(/Deleted account/);
  expect((await server.counts(owner)).accounts).toBe('1');
  const feed=await server.pull(owner,'0',null,10);expect(feed.batches.map(b=>b.revision)).toEqual(['1','2','3']);
 });
});
