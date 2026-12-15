import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { RemoteController, type SourcePort } from '../../src/remote/controller';
import type { AuthIdentity, AuthPort } from '../../src/auth/supabase-adapter';
import { SyncFailure, type SyncTransport } from '../../src/sync/engine';
import { createTransactionCommand, createDefaultCommandContext } from '../../src/application';
import { sqlTestServer } from './sql-test-server';
import { legacyRecoveryFixture as recoveryFixture } from '../recovery-fixture';
import { calculateAvailabilityBalances } from '../../src/domain';
import {prepareBootstrap,jsonDigest} from '../../src/sync/protocol';

let server:Awaited<ReturnType<typeof sqlTestServer>>;
const controllers:RemoteController[]=[];
beforeAll(async()=>{server=await sqlTestServer();},30_000);
afterAll(async()=>{await server?.close();});
afterEach(()=>{controllers.splice(0).forEach((controller)=>controller.dispose());vi.restoreAllMocks();});
function storage():Storage {
  const values=new Map<string,string>();
  return {get length(){return values.size;},key:(index)=>[...values.keys()][index]??null,clear:()=>values.clear(),getItem:(key)=>values.get(key)??null,setItem:(key,value)=>{values.set(key,value);},removeItem:(key)=>{values.delete(key);}};
}
async function setup() {
  const owner=await server.user();const sourceOwner=crypto.randomUUID();const state=recoveryFixture(sourceOwner);const saved=storage();
  let identity:AuthIdentity={userId:owner,expiresAt:2000,writesEnabled:true};let failure:unknown;let notify:(userId?:string)=>void=()=>{};
  const auth:AuthPort={verify:vi.fn(async()=>{if(failure)throw failure;return identity;}),login:vi.fn(async()=>{}),logout:vi.fn(async()=>{}),callback:vi.fn(async()=>{}),onChange:(listener)=>{notify=listener;return ()=>{notify=()=>{};};}};
  const source:SourcePort={read:async()=>({ownerId:sourceOwner,state:structuredClone(state)})};
  const transport:SyncTransport={apply:(envelope)=>server.apply(owner,envelope),pull:(after,through)=>server.pull(owner,after,through)};
  const make=(port=transport)=>{const controller=new RemoteController('synthetic-controller',auth,port,saved,source,'test',()=>1000);controllers.push(controller);return controller;};
  const controller=make();await controller.start();
  return {owner,sourceOwner,state,saved,auth,source,transport,controller,make,fail:(reason:unknown)=>{failure=reason;},identity:(next:AuthIdentity)=>{identity=next;},notify:(userId?:string)=>notify(userId)};
}
async function associate(fixture:Awaited<ReturnType<typeof setup>>) {
  const preview=await fixture.controller.previewLocalSource();await fixture.controller.associateLocal(preview.digest);
  expect(fixture.controller.getSnapshot().session.canView).toBe(true);
}

describe('controlador local de sessão com SQL e identidades simuladas',()=>{
  it('aguarda a reverificação da mesma sessão antes de consultar planejamento',async()=>{
    const f=await setup();await associate(f);
    f.auth.readPlanning=vi.fn(async()=>({revision:0,document:null}));
    f.auth.writePlanning=vi.fn(async()=>({revision:0,document:null,applied:false}));
    f.controller.dispose();const next=f.make();await next.start();
    let release!: (identity:AuthIdentity)=>void;
    vi.mocked(f.auth.verify).mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}));
    const verification=next.verify(false);
    const read=next.planningCloud!.read();
    expect(f.auth.readPlanning).not.toHaveBeenCalled();
    release({userId:f.owner,expiresAt:2000,writesEnabled:true});
    await verification;
    await expect(read).resolves.toEqual({revision:0,document:null});
    expect(f.auth.readPlanning).toHaveBeenCalledTimes(1);
  });
  it('recusa planejamento se houver logout durante a reverificação, sem chamar RPC',async()=>{
    const f=await setup();await associate(f);
    f.auth.readPlanning=vi.fn(async()=>({revision:0,document:null}));
    f.auth.writePlanning=vi.fn(async()=>({revision:0,document:null,applied:false}));
    f.controller.dispose();const next=f.make();await next.start();
    let release!: (identity:AuthIdentity)=>void;
    vi.mocked(f.auth.verify).mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}));
    const verification=next.verify(false);
    const read=next.planningCloud!.read();
    const rejected=expect(read).rejects.toThrow(/Confirme sua sessão/);
    await next.logout();
    release({userId:f.owner,expiresAt:2000,writesEnabled:true});
    await verification;await rejected;
    expect(f.auth.readPlanning).not.toHaveBeenCalled();
  });
  it('não republica projeção em consultas sem alterações e diagnostica leitura sem revelar detalhes',async()=>{
    const f=await setup();await associate(f);
    await f.controller.sync();
    const revision=f.controller.getSnapshot().dataRevision;
    expect(await f.controller.sync()).toBe('synced');
    expect(f.controller.getSnapshot().dataRevision).toBe(revision);
    const pull=vi.spyOn(f.transport,'pull').mockRejectedValue(new Error('synthetic-private-provider-details'));
    expect(await f.controller.sync()).toBe('retry_later');
    expect(f.controller.getSnapshot().notice).toMatch(/consulta das revisões no servidor falhou/);
    expect(f.controller.getSnapshot().notice).not.toContain('synthetic-private-provider-details');
    expect(f.controller.getSnapshot().syncConfirmed).toBe(false);
    pull.mockRestore();
    expect(await f.controller.sync()).toBe('synced');
    expect(f.controller.getSnapshot().syncConfirmed).toBe(true);
  });
  it('confirma somente uma sincronização bem-sucedida e invalida após falha de leitura ou mudança de sessão',async()=>{
    const f=await setup();
    expect(f.controller.getSnapshot().syncConfirmed).toBe(false);
    await associate(f);
    expect(await f.controller.sync()).toBe('synced');
    expect(f.controller.getSnapshot().syncConfirmed).toBe(true);
    const pull=vi.spyOn(f.transport,'pull').mockRejectedValue(new SyncFailure('offline','SYNTHETIC_OFFLINE'));
    expect(await f.controller.sync()).toBe('offline');
    expect(f.controller.getSnapshot().syncConfirmed).toBe(false);
    pull.mockRestore();
    expect(await f.controller.sync()).toBe('synced');
    expect(f.controller.getSnapshot().syncConfirmed).toBe(true);
    await f.controller.verify(false);
    expect(f.controller.getSnapshot().syncConfirmed).toBe(false);
    await f.controller.logout();
    expect(f.controller.getSnapshot().syncConfirmed).toBe(false);
  });
  it('encaminha todos os parâmetros bancários, inclusive a continuação, sem descartá-los',async()=>{
    const f=await setup();
    const read=vi.fn(async()=>({results:[],next:null}));
    f.auth.readBank=read;
    const accountId='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    const next='?accountId='+accountId+'&dateFrom=2026-10-01&after=c%2B1';
    await f.controller.readBank('transactions',accountId,'c+1','2026-10-01',next);
    expect(read).toHaveBeenCalledWith('transactions',accountId,'c+1','2026-10-01',next);
  });

  it('associa explicitamente, preserva origem e continua gravando após expiração/reabertura offline',async()=>{
    const f=await setup();await associate(f);
    expect(f.state.accounts[0]!.userId).toBe(f.sourceOwner);
    const stored=await f.controller.getSnapshot().store!.read();expect(stored.meta).toMatchObject({binding:'active',sourceOwnerId:f.sourceOwner,sourceMode:'i2'});
    f.fail(new SyncFailure('offline','SYNTHETIC_OFFLINE'));f.controller.dispose();const reopened=f.make();await reopened.start();
    expect(reopened.getSnapshot().session).toMatchObject({canView:true,canWriteLocal:true,canTransmit:false});
    const command=createTransactionCommand({accountId:stored.projection.accounts[0]!.id,kind:'income',amountCents:1n,date:'2026-10-26',description:'Centavo sintético offline',realized:true},createDefaultCommandContext(f.owner));
    await reopened.enqueue(command);expect(await reopened.sync()).toBe('login_required');
    expect((await reopened.getSnapshot().store!.read()).pending).toHaveLength(1);
  });
  it('retoma associação depois de perder resposta e memória do controlador',async()=>{
    const f=await setup();f.controller.dispose();
    const lost=f.make({...f.transport,apply:async(envelope)=>{await f.transport.apply(envelope);throw new SyncFailure('offline','SYNTHETIC_LOST_RESPONSE');}});
    await lost.start();await lost.associateEmpty();expect(lost.getSnapshot().session.canView).toBe(false);
    const association=(await lost.getSnapshot().store!.read()).meta.associationId;
    await expect(lost.associateEmpty()).rejects.toThrow();
    expect((await lost.getSnapshot().store!.read()).meta.associationId).toBe(association);
    lost.dispose();
    const reopened=f.make();await reopened.start();await reopened.sync();
    expect(reopened.getSnapshot().session.canView).toBe(true);
    expect((await reopened.getSnapshot().store!.read()).meta.associationId).toBe(association);
    expect(await server.counts(f.owner)).toMatchObject({sync_batches:'1',operation_receipts:'1'});
  });
  it('mudança na origem impede ativação depois do commit remoto',async()=>{
    const f=await setup();const preview=await f.controller.previewLocalSource();
    const apply=f.transport.apply;vi.spyOn(f.transport,'apply').mockImplementation(async(envelope)=>{
      const receipt=await apply(envelope);f.state.accounts[0]!.name='Origem sintética alterada';return receipt;
    });
    await f.controller.associateLocal(preview.digest);
    expect(f.controller.getSnapshot().session.canView).toBe(false);
    expect((await f.controller.getSnapshot().store!.read()).meta.binding).toBe('verifying_source');
    expect(f.controller.getSnapshot().notice).toMatch(/origem local não corresponde/);
  });
  it('logout offline bloqueia imediatamente, persiste e mantém pendência sem aceitar token/evento tardio',async()=>{
    const f=await setup();await associate(f);const store=f.controller.getSnapshot().store!;const initial=await store.read();
    await f.controller.enqueue(createTransactionCommand({accountId:initial.projection.accounts[0]!.id,kind:'income',amountCents:1n,date:'2026-10-26',description:'Pendente sintético',realized:true},createDefaultCommandContext(f.owner)));
    vi.mocked(f.auth.logout).mockRejectedValue(new Error('Synthetic offline signout'));
    const logout=f.controller.logout();expect(f.controller.getSnapshot().session.canView).toBe(false);await logout;
    f.notify(f.owner);await f.controller.verify();expect(f.controller.getSnapshot().session.canView).toBe(false);
    const reopened=f.make();await reopened.start();expect(reopened.getSnapshot().session.canView).toBe(false);
    expect((await store.read()).pending).toHaveLength(1);
    await reopened.verify(true);expect(reopened.getSnapshot().session.canView).toBe(true);
    expect((await reopened.getSnapshot().store!.read()).pending).toHaveLength(1);
  });
  it('resposta de verificação iniciada antes do logout não desbloqueia',async()=>{
    const f=await setup();await associate(f);
    let finish!:(identity:AuthIdentity)=>void;vi.mocked(f.auth.verify).mockImplementationOnce(()=>new Promise((resolve)=>{finish=resolve;}));
    const verification=f.controller.verify();await f.controller.logout();finish({userId:f.owner,expiresAt:2000,writesEnabled:true});await verification;
    expect(f.controller.getSnapshot().session).toMatchObject({canView:false,canTransmit:false});
  });
  it('conta diferente bloqueia a visão anterior e não herda associação',async()=>{
    const f=await setup();await associate(f);const previous=f.controller.getSnapshot().store!;const before=await previous.read();
    f.identity({userId:await server.user(),expiresAt:2000,writesEnabled:true});await f.controller.verify(true);
    expect(f.controller.getSnapshot().session.canView).toBe(false);
    expect(f.controller.getSnapshot().store!.userId).not.toBe(previous.userId);
    expect((await f.controller.getSnapshot().store!.read()).confirmed.accounts).toEqual([]);
    expect(calculateAvailabilityBalances(before.confirmed).totalCents).toBe(99802n);
  });
  it('readiness falso impede carga/envio, sem promover base sintética',async()=>{
    const f=await setup();f.identity({userId:f.owner,expiresAt:2000,writesEnabled:false});await f.controller.verify();
    await expect(f.controller.associateEmpty()).rejects.toThrow(/liberação/);
    expect((await f.controller.getSnapshot().store!.read()).meta.binding).toBe('unbound');
  });
  it('preserva novas gravações locais com sessão verificada e envio remoto desativado',async()=>{
    const f=await setup();await associate(f);
    const apply=vi.spyOn(f.transport,'apply');
    f.identity({userId:f.owner,expiresAt:2000,writesEnabled:false});
    await f.controller.verify();
    expect(f.controller.getSnapshot().session).toMatchObject({onlineVerified:true,canWriteLocal:true,canTransmit:false});
    const store=f.controller.getSnapshot().store!;
    const state=await store.read();
    await f.controller.enqueue(createTransactionCommand({accountId:state.projection.accounts[0]!.id,kind:'income',amountCents:100n,date:'2026-10-26',description:'Registro local com envio pausado',realized:true},createDefaultCommandContext(f.owner)));
    await f.controller.sync();
    expect((await store.read()).pending).toHaveLength(1);
    expect(apply).not.toHaveBeenCalled();
  });
  it('acesso revogado bloqueia visão e preserva namespace',async()=>{
    const f=await setup();await associate(f);const store=f.controller.getSnapshot().store!;
    f.fail(new SyncFailure('access_denied','SYNTHETIC_DENIED'));await f.controller.verify();
    expect(f.controller.getSnapshot().session.canView).toBe(false);expect((await store.read()).confirmed.accounts).toHaveLength(2);
  });
  it.each(['account-event','revoked'])('falha de armazenamento durante bloqueio %s também remove a visão publicada',async(mode)=>{
    const f=await setup();await associate(f);
    vi.spyOn(f.saved,'setItem').mockImplementation(()=>{throw new Error('Synthetic storage failure');});
    if(mode==='account-event')expect(()=>f.notify(crypto.randomUUID())).not.toThrow();
    else {f.fail(new SyncFailure('access_denied','SYNTHETIC_DENIED'));await f.controller.verify();}
    expect(f.controller.getSnapshot().session).toMatchObject({canView:false,canWriteLocal:false,canTransmit:false});
    expect((await f.controller.getSnapshot().store!.read()).confirmed.accounts).toHaveLength(2);
  });
});

describe('recuperação I3 não concede autenticação nem escrita remota',()=>{
  it('recusa recuperação no navegador sem Web Locks e preserva a base',async()=>{
    const f=await setup();await associate(f);
    const {exportSyncBackup}=await import('../../src/sync/export-backup');
    const store=f.controller.getSnapshot().store!;
    const backup=await exportSyncBackup(store,'synthetic-controller');
    const before=await store.read();
    vi.stubGlobal('window',{});
    vi.stubGlobal('navigator',{locks:undefined});
    try {
      await expect(f.controller.recoverBackup(backup)).rejects.toThrow(/coordenação necessária/);
      expect(await store.read()).toEqual(before);
    } finally {vi.unstubAllGlobals();}
  });
  it('recusa novos lançamentos enquanto a recuperação está em andamento',async()=>{
    const f=await setup();await associate(f);
    const store=f.controller.getSnapshot().store!;
    const {exportSyncBackup}=await import('../../src/sync/export-backup');
    const backup=await exportSyncBackup(store,'synthetic-controller');
    let release!:()=>void;
    const pendingRecovery=new Promise<void>((resolve)=>{release=resolve;});
    vi.spyOn(store,'recoverBackup').mockImplementation(async()=>{await pendingRecovery;});
    const restoring=f.controller.recoverBackup(backup);
    const before=await store.read();
    const command=createTransactionCommand({accountId:before.projection.accounts[0]!.id,kind:'income',amountCents:1n,date:'2026-10-26',description:'Concorrência sintética',realized:true},createDefaultCommandContext(f.owner));
    try {
      await expect(f.controller.enqueue(command)).rejects.toThrow(/Aguarde a recuperação/);
      expect((await store.read()).pending).toHaveLength(before.pending.length);
    } finally {release();await restoring;}
  });
  it('exige login, restaura no aparelho novo com gate falso e conserva bloqueio remoto',async()=>{
    const f=await setup();await associate(f);
    const {exportSyncBackup}=await import('../../src/sync/export-backup');
    const json=await exportSyncBackup(f.controller.getSnapshot().store!,'synthetic-controller');
    const identity={userId:f.owner,expiresAt:2000,writesEnabled:false};
    const auth:AuthPort={...f.auth,verify:async()=>identity};const saved=storage();
    const other=new RemoteController('synthetic-controller',auth,f.transport,saved,f.source,'new-device',()=>1000);controllers.push(other);
    await expect(other.recoverBackup(json)).rejects.toThrow(/Entre/);
    await other.start();await other.recoverBackup(json);
    expect(other.getSnapshot().session).toMatchObject({canView:true,canTransmit:false,onlineVerified:true});
    expect((await other.getSnapshot().store!.read()).projection).toEqual((await f.controller.getSnapshot().store!.read()).projection);
    await other.logout();await expect(other.recoverBackup(json)).rejects.toThrow(/Entre/);
    expect(other.getSnapshot().session.canView).toBe(false);
  });
});

it('compartilha apenas consultas bancárias simultâneas idênticas; nova tentativa continua independente',async()=>{
 const f=await setup();let finish!:(value:unknown)=>void;const pending=new Promise(resolve=>{finish=resolve;});const read=vi.fn().mockReturnValueOnce(pending).mockResolvedValue({results:[]});f.auth.readBank=read;
 const first=f.controller.readBank('connections'),second=f.controller.readBank('connections');expect(read).toHaveBeenCalledTimes(1);finish({results:[]});expect(await first).toEqual(await second);
 await f.controller.readBank('connections');expect(read).toHaveBeenCalledTimes(2);
 await Promise.all([f.controller.readBank('accounts','a'),f.controller.readBank('accounts','b')]);expect(read).toHaveBeenCalledTimes(4);
});

it('durante a restauração suspende também recuperação, importação, associação, leitura e sincronização locais',async()=>{
 const f=await setup();await associate(f);
 const store=f.controller.getSnapshot().store!,before=await store.read(),pull=vi.spyOn(f.transport,'pull'),read=vi.fn(async()=>({results:[]}));f.auth.readBank=read;
 f.identity({userId:f.owner,expiresAt:2000,writesEnabled:false,financialSchemaVersion:4,recoveryFrozen:true,stagedFactoryGeneration:crypto.randomUUID()});
 await f.controller.verify(false);
 expect(f.controller.getSnapshot().session.recoveryFrozen).toBe(true);
 await expect(f.controller.recoverBackup('{}')).rejects.toThrow();
 await expect(f.controller.importBackupOperations('{}')).rejects.toThrow();
 await expect(f.controller.joinExisting()).rejects.toThrow();
 await expect(f.controller.associateEmpty()).rejects.toThrow();
 await expect(f.controller.previewLocalSource()).rejects.toThrow();
 await expect(f.controller.acceptRemoteConflict(crypto.randomUUID())).rejects.toThrow();
 await expect(f.controller.readBank('connections')).rejects.toThrow();
 expect(await f.controller.sync()).toBe('retry_later');expect(pull).not.toHaveBeenCalled();expect(read).not.toHaveBeenCalled();
 expect(await store.read()).toEqual(before);
});

it('prepara a associação vazia em namespace separado, sem trocar a base ativa',async()=>{
 const f=await setup();await associate(f);
 const previous=f.controller.getSnapshot().store!,before=await previous.read(),generation=crypto.randomUUID();
 const envelope=await prepareBootstrap({accounts:[],categories:[],events:[],settlements:[],postings:[],outbox:[]},generation,f.owner,generation);
 const receipt={protocolVersion:1 as const,userId:f.owner,operationId:generation,revision:'1',digest:await jsonDigest(envelope),coveredOperations:[]};
 const page={protocolVersion:1 as const,userId:f.owner,after:'0',through:'1',cursor:'1',batches:[{revision:'1',envelope,receipt}]};
 f.auth.initializeFactoryEmpty=vi.fn(async()=>receipt);
 await expect(f.controller.initializeFactoryEmpty()).rejects.toThrow();
 expect(f.auth.initializeFactoryEmpty).not.toHaveBeenCalled();
 f.identity({userId:f.owner,expiresAt:2000,writesEnabled:false,financialSchemaVersion:4,recoveryFrozen:true,stagedFactoryGeneration:generation});
 await f.controller.verify(false);
 const pull=vi.spyOn(f.transport,'pull').mockResolvedValue(page);
 const first=await f.controller.initializeFactoryEmpty();
 expect(first).toEqual({namespace:'factory-'+generation,revision:'1',auxiliaryScope:'factory-'+generation+'.synthetic-controller'});
 expect(await f.controller.initializeFactoryEmpty()).toEqual(first);
 expect(f.auth.initializeFactoryEmpty).toHaveBeenCalledWith(generation);
 expect(pull).toHaveBeenCalledWith('0',null);
 expect(f.controller.getSnapshot().store).toBe(previous);
 expect(await previous.read()).toEqual(before);
 expect(f.controller.getSnapshot().session).toMatchObject({recoveryFrozen:true,canWriteLocal:false,canTransmit:false});
 pull.mockResolvedValue({...page,through:'2'});
 await expect(f.controller.initializeFactoryEmpty()).rejects.toThrow(/Checkpoint vazio/);
 expect(await previous.read()).toEqual(before);
});
