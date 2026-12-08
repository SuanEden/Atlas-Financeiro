export type AuxiliarySnapshotModule='asset_positions'|'card_payment_links'|'category_patterns';
export interface AuxiliarySnapshot {revision:string;operationId:string;payload:unknown;recordedAt:string}
export interface AuxiliarySnapshotPort {
 read(module:AuxiliarySnapshotModule):Promise<AuxiliarySnapshot|null>;
 append(module:AuxiliarySnapshotModule,expectedRevision:string,operationId:string,payload:unknown):Promise<AuxiliarySnapshot>;
}
export interface AuxiliarySnapshotAdapter<T extends unknown[]> {
 empty:T;
 readLocal():T;
 writeLocal(value:T):void;
 validate(value:unknown):T;
 identity(value:T[number]):string;
}
export interface AuxiliarySnapshotSyncState {
 enabled:boolean;
 revision:string;
 pending:boolean;
 conflict:boolean;
 conflictRevision?:string;
}
type Conflict<T>={revision:string;payload:T};
type Metadata<T extends unknown[]>={version:1;enabled:boolean;revision:string;baseline:T;conflict?:Conflict<T>};
export interface AuxiliarySnapshotSyncArgs<T extends unknown[]> {
 storage:Storage;ownerId:string;serverId:string;module:AuxiliarySnapshotModule;
 adapter:AuxiliarySnapshotAdapter<T>;port:AuxiliarySnapshotPort;
 canRead:()=>boolean;canSend:()=>boolean;
}
const revisionPattern=/^(0|[1-9][0-9]{0,18})$/;
function assertContext(ownerId:string,serverId:string,module:AuxiliarySnapshotModule){
 if(typeof ownerId!=='string'||ownerId.length<1||ownerId.length>200||typeof serverId!=='string'||!/^[a-z0-9.-]{1,100}$/.test(serverId)||!['asset_positions','card_payment_links','category_patterns'].includes(module))throw new Error('Contexto de sincronização inválido.');
}
function key(ownerId:string,serverId:string,module:AuxiliarySnapshotModule){return 'atlas:auxiliary-sync:v1:'+module+':'+serverId+':'+ownerId;}
function canonical(value:unknown):unknown{
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value as Record<string,unknown>).sort().map(k=>[k,canonical((value as Record<string,unknown>)[k])]));
 return value;
}
function same<T extends unknown[]>(left:T,right:T,identity:(row:T[number])=>string){
 const sort=(rows:T)=>rows.slice().sort((a,b)=>identity(a).localeCompare(identity(b))).map(canonical);
 return JSON.stringify(sort(left))===JSON.stringify(sort(right));
}
function readMetadata<T extends unknown[]>(storage:Storage,storageKey:string,adapter:AuxiliarySnapshotAdapter<T>):Metadata<T>|undefined{
 const raw=storage.getItem(storageKey);if(raw===null)return undefined;
 const value=JSON.parse(raw) as Record<string,unknown>;
 if(!value||typeof value!=='object'||!['baseline','enabled','revision','version'].every(k=>k in value)||Object.keys(value).some(k=>!['baseline','enabled','revision','version','conflict'].includes(k))||value.version!==1||typeof value.enabled!=='boolean'||typeof value.revision!=='string'||!revisionPattern.test(value.revision))throw new Error('Metadados de sincronização inválidos. Os dados locais foram preservados.');
 const baseline=adapter.validate(value.baseline);
 let conflict:Conflict<T>|undefined;
 if(value.conflict!==undefined){
  const c=value.conflict as Record<string,unknown>;
  if(!c||typeof c!=='object'||Object.keys(c).sort().join(',')!=='payload,revision'||typeof c.revision!=='string'||!revisionPattern.test(c.revision))throw new Error('Conflito local inválido. Os dados foram preservados.');
  conflict={revision:c.revision,payload:adapter.validate(c.payload)};
 }
 return {version:1,enabled:value.enabled,revision:value.revision,baseline,...(conflict?{conflict}:{})};
}
function saveMetadata<T extends unknown[]>(storage:Storage,storageKey:string,meta:Metadata<T>){storage.setItem(storageKey,JSON.stringify(meta));}
function stateOf<T extends unknown[]>(meta:Metadata<T>,local:T,adapter:AuxiliarySnapshotAdapter<T>):AuxiliarySnapshotSyncState{
 return {enabled:meta.enabled,revision:meta.revision,pending:!same(local,meta.baseline,adapter.identity),conflict:!!meta.conflict,...(meta.conflict?{conflictRevision:meta.conflict.revision}:{})};
}
export function validateAuxiliarySnapshotResponse(value:unknown):AuxiliarySnapshot|null{
 if(value===null)return null;
 if(!value||typeof value!=='object')throw new Error('Resposta de sincronização inválida.');
 const row=value as Record<string,unknown>;
 if(typeof row.revision!=='string'||!revisionPattern.test(row.revision)||row.revision==='0'||typeof row.operationId!=='string'||!row.operationId||row.operationId.length>200||typeof row.recordedAt!=='string'||!Number.isFinite(Date.parse(row.recordedAt))||!Array.isArray(row.payload))throw new Error('Revisão remota inválida.');
 return {revision:row.revision,operationId:row.operationId,payload:row.payload,recordedAt:row.recordedAt};
}
function validateSnapshot<T extends unknown[]>(value:unknown,adapter:AuxiliarySnapshotAdapter<T>):AuxiliarySnapshot{
 const snapshot=validateAuxiliarySnapshotResponse(value);
 if(!snapshot)throw new Error('Snapshot remoto ausente.');
 return {...snapshot,payload:adapter.validate(snapshot.payload)};
}
function mergeThreeWay<T extends unknown[]>(base:T,local:T,remote:T,adapter:AuxiliarySnapshotAdapter<T>):T|undefined{
 const b=new Map(base.map(row=>[adapter.identity(row),row])),l=new Map(local.map(row=>[adapter.identity(row),row])),r=new Map(remote.map(row=>[adapter.identity(row),row]));
 const keys=[...new Set([...b.keys(),...l.keys(),...r.keys()])].sort(),merged:T[number][]=[];
 const equal=(a:T[number]|undefined,c:T[number]|undefined)=>a===undefined||c===undefined?a===c:JSON.stringify(canonical(a))===JSON.stringify(canonical(c));
 for(const id of keys){
  const before=b.get(id),left=l.get(id),right=r.get(id),leftChanged=!equal(left,before),rightChanged=!equal(right,before);
  if(!leftChanged){if(right!==undefined)merged.push(right);}
  else if(!rightChanged){if(left!==undefined)merged.push(left);}
  else if(equal(left,right)){if(left!==undefined)merged.push(left);}
  else return undefined;
 }
 try{return adapter.validate(merged);}catch{return undefined;}
}
async function appendSnapshot<T extends unknown[]>(args:AuxiliarySnapshotSyncArgs<T>,meta:Metadata<T>,local:T,storageKey:string):Promise<AuxiliarySnapshotSyncState>{
 if(!args.canRead()||!args.canSend())return stateOf(meta,local,args.adapter);
 const metadataBefore=args.storage.getItem(storageKey);
 const operationId=crypto.randomUUID();
 const appended=validateSnapshot(await args.port.append(args.module,meta.revision,operationId,local),args.adapter);
 if(!args.canRead())return stateOf(meta,local,args.adapter);
 if(!same(appended.payload as T,local,args.adapter.identity)||BigInt(appended.revision)!==BigInt(meta.revision)+1n)throw new Error('A nuvem não confirmou a revisão exata do snapshot.');
 const next:Metadata<T>={version:1,enabled:meta.enabled,revision:appended.revision,baseline:appended.payload as T};
 if(args.storage.getItem(storageKey)!==metadataBefore)throw new Error('Metadados mudaram durante o envio; confira novamente.');
 saveMetadata(args.storage,storageKey,next);
 return stateOf(next,args.adapter.validate(args.adapter.readLocal()),args.adapter);
}
/** Three-way merge with compare-and-swap. Divergent edits to the same item are never overwritten. */
export async function syncAuxiliarySnapshot<T extends unknown[]>(args:AuxiliarySnapshotSyncArgs<T>):Promise<AuxiliarySnapshotSyncState>{
 assertContext(args.ownerId,args.serverId,args.module);
 const storageKey=key(args.ownerId,args.serverId,args.module);
 let local=args.adapter.validate(args.adapter.readLocal());
 const metadataBefore=args.storage.getItem(storageKey);
 let meta=readMetadata(args.storage,storageKey,args.adapter)??{version:1 as const,enabled:false,revision:'0',baseline:args.adapter.validate(args.adapter.empty)};
 if(!args.canRead())return stateOf(meta,local,args.adapter);
 const raw=await args.port.read(args.module);
 if(!args.canRead())return stateOf(meta,local,args.adapter);
 if(args.storage.getItem(storageKey)!==metadataBefore)throw new Error('Metadados mudaram durante a leitura; confira novamente.');
 local=args.adapter.validate(args.adapter.readLocal());
 const remote=raw===null?null:validateSnapshot(raw,args.adapter);
 if(meta.conflict){
  if(remote&&BigInt(remote.revision)>BigInt(meta.conflict.revision)){
   meta={...meta,conflict:{revision:remote.revision,payload:remote.payload as T}};saveMetadata(args.storage,storageKey,meta);
  }
  return stateOf(meta,local,args.adapter);
 }
 if(!remote){
  if(meta.revision!=='0'){
   meta={...meta,conflict:{revision:'0',payload:args.adapter.validate(args.adapter.empty)}};saveMetadata(args.storage,storageKey,meta);return stateOf(meta,local,args.adapter);
  }
  if(!same(local,meta.baseline,args.adapter.identity)&&meta.enabled&&args.canSend())return appendSnapshot(args,meta,local,storageKey);
  saveMetadata(args.storage,storageKey,meta);return stateOf(meta,local,args.adapter);
 }
 const remoteRevision=BigInt(remote.revision),localRevision=BigInt(meta.revision);
 if(remoteRevision<localRevision||(remoteRevision===localRevision&&!same(remote.payload as T,meta.baseline,args.adapter.identity))){
  meta={...meta,conflict:{revision:remote.revision,payload:remote.payload as T}};saveMetadata(args.storage,storageKey,meta);return stateOf(meta,local,args.adapter);
 }
 if(remoteRevision===localRevision){
  if(same(local,meta.baseline,args.adapter.identity))return stateOf(meta,local,args.adapter);
  if(meta.enabled&&args.canSend())return appendSnapshot(args,meta,local,storageKey);
  saveMetadata(args.storage,storageKey,meta);return stateOf(meta,local,args.adapter);
 }
 if(same(local,meta.baseline,args.adapter.identity)){
  args.adapter.writeLocal(remote.payload as T);
  meta={version:1,enabled:meta.enabled,revision:remote.revision,baseline:remote.payload as T};
  saveMetadata(args.storage,storageKey,meta);return stateOf(meta,remote.payload as T,args.adapter);
 }
 if(same(local,remote.payload as T,args.adapter.identity)){
  meta={version:1,enabled:meta.enabled,revision:remote.revision,baseline:remote.payload as T};
  saveMetadata(args.storage,storageKey,meta);return stateOf(meta,local,args.adapter);
 }
 const merged=mergeThreeWay(meta.baseline,local,remote.payload as T,args.adapter);
 if(!merged){
  meta={...meta,conflict:{revision:remote.revision,payload:remote.payload as T}};saveMetadata(args.storage,storageKey,meta);return stateOf(meta,local,args.adapter);
 }
 if(!same(merged,local,args.adapter.identity))args.adapter.writeLocal(merged);
 meta={version:1,enabled:meta.enabled,revision:remote.revision,baseline:remote.payload as T};
 if(!same(merged,remote.payload as T,args.adapter.identity)&&meta.enabled&&args.canSend())return appendSnapshot(args,meta,merged,storageKey);
 saveMetadata(args.storage,storageKey,meta);return stateOf(meta,merged,args.adapter);
}
export function enableAuxiliarySnapshotSync<T extends unknown[]>(args:AuxiliarySnapshotSyncArgs<T>):AuxiliarySnapshotSyncState{
 assertContext(args.ownerId,args.serverId,args.module);
 if(!args.canRead()||!args.canSend())throw new Error('Ative a sincronização somente com sessão online e envio autorizado.');
 const storageKey=key(args.ownerId,args.serverId,args.module),local=args.adapter.validate(args.adapter.readLocal());
 const meta=readMetadata(args.storage,storageKey,args.adapter)??{version:1 as const,enabled:false,revision:'0',baseline:args.adapter.validate(args.adapter.empty)};
 if(meta.conflict)throw new Error('Resolva o conflito antes de ativar a sincronização.');
 const next={...meta,enabled:true};saveMetadata(args.storage,storageKey,next);return stateOf(next,local,args.adapter);
}
export async function resolveAuxiliarySnapshotConflict<T extends unknown[]>(args:AuxiliarySnapshotSyncArgs<T>&{choice:'local'|'remote'}):Promise<AuxiliarySnapshotSyncState>{
 assertContext(args.ownerId,args.serverId,args.module);
 if(!args.canRead())throw new Error('Entre novamente para revisar o conflito.');
 const storageKey=key(args.ownerId,args.serverId,args.module),meta=readMetadata(args.storage,storageKey,args.adapter);
 if(!meta?.conflict)throw new Error('Não existe conflito pendente.');
 const reviewedLocal=args.adapter.validate(args.adapter.readLocal()),metadataBefore=args.storage.getItem(storageKey);
 const latestRaw=await args.port.read(args.module);
 if(!args.canRead())throw new Error('A sessão mudou durante a revisão.');
 if(!latestRaw)throw new Error('O snapshot remoto não está mais disponível.');
 const latest=validateSnapshot(latestRaw,args.adapter);
 if(latest.revision!==meta.conflict.revision){
  const next={...meta,conflict:{revision:latest.revision,payload:latest.payload as T}};saveMetadata(args.storage,storageKey,next);
  throw new Error('A nuvem mudou durante a revisão. Atualize e confira a versão mais recente.');
 }
 const local=args.adapter.validate(args.adapter.readLocal());
 if(args.storage.getItem(storageKey)!==metadataBefore||!same(local,reviewedLocal,args.adapter.identity))throw new Error('A cópia local mudou durante a revisão; confira novamente.');
 if(args.choice==='local'){
  if(!args.canSend())throw new Error('Manter a versão local exige envio autorizado.');
  const next:Metadata<T>={version:1,enabled:true,revision:latest.revision,baseline:latest.payload as T};
  saveMetadata(args.storage,storageKey,next);return stateOf(next,local,args.adapter);
 }
 args.adapter.writeLocal(latest.payload as T);
 const next:Metadata<T>={version:1,enabled:meta.enabled,revision:latest.revision,baseline:latest.payload as T};
 saveMetadata(args.storage,storageKey,next);return stateOf(next,latest.payload as T,args.adapter);
}
