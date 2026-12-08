import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {sqlTestServer} from './sql-test-server';
import {createAccountCommand} from '../../src/application';
import {commandEnvelope} from '../../src/sync/protocol';
let server:Awaited<ReturnType<typeof sqlTestServer>>;
beforeAll(async()=>{server=await sqlTestServer();},30000);afterAll(async()=>{await server?.close();});
async function append(owner:string,module:string,expected:string,operation:string,payload:unknown){return server.asUser(owner,async()=>server.db.query<{result:unknown}>('select api.auxiliary_snapshot_append($1,$2::bigint,$3::uuid,$4::jsonb) as result',[module,expected,operation,JSON.stringify(payload)]));}
describe('snapshots auxiliares privados e versionados',()=>{
 it('isola por proprietário, usa compare-and-swap e aceita replay idempotente',async()=>{
  const owner=await server.user(),other=await server.user(),op=crypto.randomUUID();
  const first=await append(owner,'asset_positions','0',op,[]);
  expect((first.rows[0]!.result as {revision:string}).revision).toBe('1');
  const retry=await append(owner,'asset_positions','0',op,[]);
  expect((retry.rows[0]!.result as {revision:string}).revision).toBe('1');
  await expect(append(owner,'asset_positions','0',crypto.randomUUID(),[])).rejects.toThrow(/AUXILIARY_REVISION_CONFLICT/);
  const hidden=await server.asUser(other,()=>server.db.query<{result:unknown}>("select api.auxiliary_snapshot_list('asset_positions') as result"));
  expect(hidden.rows[0]?.result).toBeNull();
  const own=await server.asUser(owner,()=>server.db.query<{result:{revision:string;payload:unknown}}> ("select api.auxiliary_snapshot_list('asset_positions') as result"));
  expect(own.rows[0]?.result).toMatchObject({revision:'1',payload:[]});
 });
 it('recusa módulo, estrutura ou payload incompatíveis',async()=>{
  const owner=await server.user();
  await expect(append(owner,'unknown','0',crypto.randomUUID(),[])).rejects.toThrow();
  await expect(append(owner,'asset_positions','0',crypto.randomUUID(),[{id:'not-a-uuid'}])).rejects.toThrow();
  await expect(append(owner,'asset_positions','0',crypto.randomUUID(),[{id:crypto.randomUUID(),accountId:crypto.randomUUID(),symbol:'TEST',quantityMicros:'1000000',costPriceMicros:'1000000',marketPriceMicros:'1200000',quoteDate:'2026-12-04'}])).rejects.toThrow(/Investment account not found/);
  await expect(append(owner,'card_payment_links','0',crypto.randomUUID(),[{paymentId:'p'}])).rejects.toThrow();
  await expect(append(owner,'card_payment_links','0',crypto.randomUUID(),[{cardId:'card',paymentId:'payment',eventId:crypto.randomUUID(),date:'2026-12-04',amountCents:'10000'}])).rejects.toThrow(/Payment link does not match/);
 });
 it('mantém histórico append-only e nega escrita a conta sem autorização',async()=>{
  const owner=await server.user(),denied=await server.user(false),op=crypto.randomUUID();
  await append(owner,'card_payment_links','0',op,[]);
  await expect(server.asUser(owner,()=>server.db.exec("update atlas_private.auxiliary_snapshots set payload='[]'::jsonb where user_id='"+owner+"'"))).rejects.toThrow();
  await expect(server.asUser(owner,()=>server.db.exec("delete from atlas_private.auxiliary_snapshots where user_id='"+owner+"'"))).rejects.toThrow();
  await expect(append(denied,'asset_positions','0',crypto.randomUUID(),[])).rejects.toThrow();
  await expect(server.asUser(owner,()=>server.db.query("insert into atlas_private.auxiliary_snapshots(user_id,module,revision,operation_id,payload) values ($1,'asset_positions',5,$2,'[]'::jsonb)",[owner,crypto.randomUUID()]))).rejects.toThrow(/AUXILIARY_REVISION_CONFLICT/);
  await server.db.exec('set role anon');try{await expect(server.db.query("select api.auxiliary_snapshot_list('asset_positions')")).rejects.toThrow(/permission denied/);}finally{await server.db.exec('reset role');}
 });
});

it('recusa metadados de ativo inválidos antes de consultar a conta',async()=>{
 const owner=await server.user(),row={id:crypto.randomUUID(),accountId:crypto.randomUUID(),symbol:'TEST',quantityMicros:'1000000',costPriceMicros:'1000000',marketPriceMicros:'1200000',quoteDate:'2026-12-07'};
 await expect(append(owner,'asset_positions','0',crypto.randomUUID(),[{...row,metadata:{assetClass:'wrong',liquidity:'term',maturityDate:null}}])).rejects.toThrow(/Invalid asset metadata/);
 await expect(append(owner,'asset_positions','0',crypto.randomUUID(),[{...row,metadata:{assetClass:'fixed_income',liquidity:'term',maturityDate:'2026-02-30'}}])).rejects.toThrow(/Invalid asset maturity/);
 await expect(append(owner,'asset_positions','0',crypto.randomUUID(),[{...row,metadata:{assetClass:'fixed_income',liquidity:'term',maturityDate:'2026-12-20'}}])).rejects.toThrow(/Investment account not found/);
});
it('protege datas patrimoniais de cliente antigo',async()=>{
 const owner=await server.user();
 const plan={schemaVersion:1,ownerId:owner,revision:1,goals:[],recurrences:[],obligations:[],shared:[],rules:[],accountPreferences:[],netWorthSnapshots:[{date:'2026-12-07',accountBalanceCents:'10000',externalAssetsCents:'0',externalLiabilitiesCents:'0',accountCount:1}]};
 await server.asUser(owner,()=>server.db.query('select api.planning_compare_swap($1,$2::jsonb)',[0,JSON.stringify(plan)]));
 const {netWorthSnapshots:_history,...legacy}=plan;
 await expect(server.asUser(owner,()=>server.db.query('select api.planning_compare_swap($1,$2::jsonb)',[1,JSON.stringify(legacy)]))).rejects.toThrow(/Net worth history/);
});

it('aceita nova carteira, preserva formato legado e bloqueia remoção silenciosa dos metadados',async()=>{
 const owner=await server.user(),other=await server.user();
 const command=createAccountCommand({name:'Carteira sintética',kind:'investment',availability:'reserved',openingDate:'2026-12-07'},{userId:owner,nextId:()=>crypto.randomUUID(),today:()=> '2026-12-07',now:()=> '2026-12-07T12:00:00Z'});
 await server.apply(owner,commandEnvelope(command.operation,'0'));
 const account=await server.db.query<{id:string}>("select id from atlas_private.accounts where user_id=$1",[owner]);const accountId=account.rows[0]!.id;
 const legacy={id:crypto.randomUUID(),accountId,symbol:'TEST',quantityMicros:'1000000',costPriceMicros:'1000000',marketPriceMicros:'1200000',quoteDate:'2026-12-07'};
 const extended={...legacy,metadata:{assetClass:'fixed_income',liquidity:'term',maturityDate:'2026-12-20'}};
 await append(owner,'asset_positions','0',crypto.randomUUID(),[legacy]);
 const result=await append(owner,'asset_positions','1',crypto.randomUUID(),[extended]);
 expect(result.rows[0]?.result).toMatchObject({revision:'2',payload:[extended]});
 await expect(append(owner,'asset_positions','2',crypto.randomUUID(),[legacy])).rejects.toThrow(/metadata must be preserved/);
 await expect(append(other,'asset_positions','0',crypto.randomUUID(),[extended])).rejects.toThrow(/Investment account not found/);
});
