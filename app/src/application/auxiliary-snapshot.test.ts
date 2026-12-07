import {afterEach,describe,expect,it,vi} from 'vitest';
import {
 syncAuxiliarySnapshot,enableAuxiliarySnapshotSync,resolveAuxiliarySnapshotConflict,
 type AuxiliarySnapshotPort,type AuxiliarySnapshotAdapter,type AuxiliarySnapshot,type AuxiliarySnapshotModule,
} from './auxiliary-snapshot';
type Row={id:string;value:string};
const validate=(value:unknown):Row[]=>{
 if(!Array.isArray(value)||value.some(r=>!r||typeof r.id!=='string'||typeof r.value!=='string')||new Set(value.map(r=>r.id)).size!==value.length)throw new Error('Invalid rows');
 return value as Row[];
};
function setup(initial:Row[]=[]){
 const map=new Map<string,string>([['local',JSON.stringify(initial)]]),storage={getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v)},removeItem:(k:string)=>{map.delete(k);}} as unknown as Storage;
 const adapter:AuxiliarySnapshotAdapter<Row[]>={empty:[],readLocal:()=>validate(JSON.parse(storage.getItem('local')??'[]')),writeLocal:rows=>storage.setItem('local',JSON.stringify(rows)),validate,identity:r=>r.id};
 let remote:AuxiliarySnapshot|null=null;
 const read=vi.fn(async()=>remote);
 const append=vi.fn(async(_module:AuxiliarySnapshotModule,expected:string,operationId:string,payload:unknown):Promise<AuxiliarySnapshot>=>{
  if(remote?.operationId===operationId){if(JSON.stringify(remote.payload)!==JSON.stringify(payload))throw new Error('OPERATION_REUSED');return remote;}
  if(BigInt(remote?.revision??'0')!==BigInt(expected))throw new Error('AUXILIARY_REVISION_CONFLICT');
  const next:AuxiliarySnapshot={revision:String(BigInt(expected)+1n),operationId,payload:validate(payload),recordedAt:'2026-12-04T12:00:00.000Z'};remote=next;return next;
 });
 const port:AuxiliarySnapshotPort={read,append};
 return {storage,adapter,port,map,getRemote:()=>remote,setRemote:(r:typeof remote)=>{remote=r;}};
}
const args=(s:ReturnType<typeof setup>)=>({storage:s.storage,ownerId:'owner',serverId:'server',module:'asset_positions' as const,adapter:s.adapter,port:s.port,canRead:()=>true,canSend:()=>true});
const snapshot=(revision:string,payload:Row[]):AuxiliarySnapshot=>({revision,operationId:'op-'+revision,payload,recordedAt:'2026-12-04T12:00:00.000Z'});
afterEach(()=>vi.restoreAllMocks());
describe('sincronização de snapshots auxiliares',()=>{
 it('preserva dados locais preexistentes até a ativação explícita',async()=>{
  const s=setup([{id:'local',value:'1'}]);const state=await syncAuxiliarySnapshot(args(s));
  expect(s.port.append).not.toHaveBeenCalled();expect(s.adapter.readLocal()).toEqual([{id:'local',value:'1'}]);
  expect(state).toMatchObject({enabled:false,pending:true,conflict:false,revision:'0'});
 });
 it('envia o snapshot local após autorização e mantém revisão confirmada',async()=>{
  const s=setup([{id:'local',value:'1'}]);await syncAuxiliarySnapshot(args(s));
  await enableAuxiliarySnapshotSync(args(s));const state=await syncAuxiliarySnapshot(args(s));
  expect(s.getRemote()?.payload).toEqual([{id:'local',value:'1'}]);expect(state).toMatchObject({enabled:true,pending:false,revision:'1'});
 });
 it('recebe a nuvem em dispositivo vazio sem habilitar envio',async()=>{
  const s=setup();s.setRemote(snapshot('1',[{id:'cloud',value:'2'}]));
  const state=await syncAuxiliarySnapshot(args(s));
  expect(s.adapter.readLocal()).toEqual([{id:'cloud',value:'2'}]);expect(s.port.append).not.toHaveBeenCalled();
  expect(state).toMatchObject({enabled:false,pending:false,revision:'1'});
 });
 it('mescla inclusões independentes de dois dispositivos e envia com compare-and-swap',async()=>{
  const s=setup();s.setRemote(snapshot('1',[{id:'base',value:'0'}]));await syncAuxiliarySnapshot(args(s));
  await enableAuxiliarySnapshotSync(args(s));s.adapter.writeLocal([{id:'base',value:'0'},{id:'local',value:'1'}]);
  s.setRemote(snapshot('2',[{id:'base',value:'0'},{id:'cloud',value:'2'}]));
  const state=await syncAuxiliarySnapshot(args(s));
  expect(s.adapter.readLocal()).toEqual([{id:'base',value:'0'},{id:'cloud',value:'2'},{id:'local',value:'1'}]);
  expect(s.getRemote()?.revision).toBe('3');expect(state).toMatchObject({enabled:true,pending:false,revision:'3'});
 });
 it('detecta alterações concorrentes no mesmo item sem sobrescrever nenhum lado',async()=>{
  const s=setup([{id:'same',value:'base'}]);await syncAuxiliarySnapshot(args(s));await enableAuxiliarySnapshotSync(args(s));
  s.adapter.writeLocal([{id:'same',value:'local'}]);s.setRemote(snapshot('1',[{id:'same',value:'cloud'}]));
  const state=await syncAuxiliarySnapshot(args(s));
  expect(state.conflict).toBe(true);expect(s.adapter.readLocal()).toEqual([{id:'same',value:'local'}]);expect(s.getRemote()?.payload).toEqual([{id:'same',value:'cloud'}]);expect(s.port.append).not.toHaveBeenCalled();
 });
 it('permite escolher a nuvem ou manter explicitamente a cópia local',async()=>{
  const cloud=setup([{id:'same',value:'base'}]);await syncAuxiliarySnapshot(args(cloud));cloud.adapter.writeLocal([{id:'same',value:'local'}]);cloud.setRemote(snapshot('1',[{id:'same',value:'cloud'}]));await syncAuxiliarySnapshot(args(cloud));
  await resolveAuxiliarySnapshotConflict({...args(cloud),choice:'remote'});expect(cloud.adapter.readLocal()).toEqual([{id:'same',value:'cloud'}]);
  const local=setup([{id:'same',value:'base'}]);await syncAuxiliarySnapshot(args(local));local.adapter.writeLocal([{id:'same',value:'local'}]);local.setRemote(snapshot('1',[{id:'same',value:'cloud'}]));await syncAuxiliarySnapshot(args(local));
  await resolveAuxiliarySnapshotConflict({...args(local),choice:'local'});const state=await syncAuxiliarySnapshot(args(local));
  expect(local.getRemote()?.payload).toEqual([{id:'same',value:'local'}]);expect(state.pending).toBe(false);
 });
 it('não envia sem permissão de escrita nem após troca de sessão',async()=>{
  const s=setup([{id:'local',value:'1'}]);await syncAuxiliarySnapshot(args(s));await enableAuxiliarySnapshotSync(args(s));const blocked={...args(s),canSend:()=>false};const state=await syncAuxiliarySnapshot(blocked);
  expect(s.port.append).not.toHaveBeenCalled();expect(state.pending).toBe(true);
  let allowed=true;const changing={...args(s),canRead:()=>allowed,canSend:()=>allowed,port:{...s.port,read:async()=>{allowed=false;return null;}}};
  await syncAuxiliarySnapshot(changing);expect(s.port.append).not.toHaveBeenCalled();
 });
 it('preserva uma edição local feita enquanto a leitura remota está em andamento',async()=>{
  const s=setup();s.setRemote(snapshot('1',[{id:'cloud',value:'2'}]));
  const port={...s.port,read:async()=>{s.adapter.writeLocal([{id:'local',value:'1'}]);return s.getRemote();}};
  const state=await syncAuxiliarySnapshot({...args(s),port});
  expect(s.adapter.readLocal()).toEqual([{id:'cloud',value:'2'},{id:'local',value:'1'}]);
  expect(state.pending).toBe(true);
 });
 it('não declara envio confirmado quando existe nova alteração local durante a gravação',async()=>{
  const s=setup([{id:'local',value:'1'}]);enableAuxiliarySnapshotSync(args(s));
  const port={...s.port,append:async(...input:Parameters<AuxiliarySnapshotPort['append']>)=>{
   const result=await s.port.append(...input);s.adapter.writeLocal([{id:'local',value:'2'}]);return result;
  }};
  const state=await syncAuxiliarySnapshot({...args(s),port});
  expect(state.pending).toBe(true);expect(s.adapter.readLocal()).toEqual([{id:'local',value:'2'}]);
 });
 it('não aceita revisão remota regredida nem metadados locais adulterados',async()=>{
  const s=setup();s.setRemote(snapshot('2',[{id:'cloud',value:'2'}]));await syncAuxiliarySnapshot(args(s));
  s.setRemote(snapshot('1',[{id:'old',value:'1'}]));const state=await syncAuxiliarySnapshot(args(s));expect(state.conflict).toBe(true);
  const broken=setup();broken.storage.setItem('atlas:auxiliary-sync:v1:asset_positions:server:owner','{"version":1,"revision":"NaN"}');
  await expect(syncAuxiliarySnapshot(args(broken))).rejects.toThrow();
 });
});
