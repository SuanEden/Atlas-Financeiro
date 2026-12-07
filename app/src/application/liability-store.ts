import Dexie,{type EntityTable} from 'dexie';
import {assertEntityId} from '../domain';
import {validateLiabilities,type LiabilityRecord} from '../domain/liabilities';
import {jsonDigest} from '../sync/protocol';
export interface LiabilityPort{read():Promise<LiabilityRecord[]>;append(history:LiabilityRecord[]):Promise<LiabilityRecord[]>}
export interface LiabilitySyncState{count:number;confirmed:number;enabled:boolean;conflict:boolean;remoteCount:number|null}
interface Row{scope:string;records:LiabilityRecord[];confirmed?:number;enabled?:boolean;remoteConflict?:LiabilityRecord[]}
const canonical=(r:LiabilityRecord)=>JSON.stringify(Object.entries(r).sort(([a],[b])=>a.localeCompare(b)));
export const liabilityPrefix=(prefix:LiabilityRecord[],history:LiabilityRecord[])=>prefix.length<=history.length&&prefix.every((r,i)=>canonical(r)===canonical(history[i]!));
class DB extends Dexie{rows!:EntityTable<Row,'scope'>;constructor(name:string){super(name);this.version(1).stores({rows:'scope'});}}
export class LiabilityStore{
 readonly scope:string;readonly databaseName:string;private db:DB;
 constructor(readonly ownerId:string,readonly serverId:string,labId?:string){assertEntityId(ownerId);if(!/^[a-z0-9.-]{1,100}$/.test(serverId)||labId!==undefined&&!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(labId))throw new Error('Contexto inválido.');this.scope=serverId+':'+ownerId;this.databaseName=labId?'atlas-financeiro:recovery-lab:liabilities:'+labId:'atlas-financeiro:liabilities:v1';this.db=new DB(this.databaseName);}
 async read(){return validateLiabilities((await this.db.rows.get(this.scope))?.records??[]);}
 async update(fn:(records:LiabilityRecord[])=>LiabilityRecord[]){return this.db.transaction('rw',this.db.rows,async()=>{const row=await this.db.rows.get(this.scope);const before=validateLiabilities(row?.records??[]);const next=validateLiabilities(fn(before));if(!liabilityPrefix(before,next))throw new Error('O histórico existente não pode ser reescrito.');await this.db.rows.put({...row,scope:this.scope,records:next});return next;});}
 async syncState():Promise<LiabilitySyncState>{
  const row=await this.db.rows.get(this.scope);
  return {count:row?.records.length??0,confirmed:row?.confirmed??0,enabled:row?.enabled??false,conflict:!!row?.remoteConflict,remoteCount:row?.remoteConflict?.length??null};
 }
 async enableSync(){return this.db.transaction('rw',this.db.rows,async()=>{const row=await this.db.rows.get(this.scope);await this.db.rows.put({...row,scope:this.scope,records:row?.records??[],enabled:true});});}
 async receiveRemote(input:LiabilityRecord[]){
  const remote=validateLiabilities(input);
  return this.db.transaction('rw',this.db.rows,async()=>{
   const row=await this.db.rows.get(this.scope);const local=validateLiabilities(row?.records??[]);
   const confirmed=row?.confirmed??0;
   if(remote.length<confirmed||(!liabilityPrefix(local,remote)&&!liabilityPrefix(remote,local))){
    await this.db.rows.put({...row,scope:this.scope,records:local,remoteConflict:remote});return;
   }
   const records=remote.length>=local.length?remote:local;
   // A device with pre-existing, unconfirmed records must opt in before sending.
   const enabled=!!row?.enabled||local.length===0||remote.length>=local.length;
   await this.db.rows.put({scope:this.scope,records,confirmed:remote.length,enabled});
  });
 }
 async exportBackup(){const data={format:'atlas-liabilities-local',version:1,ownerId:this.ownerId,serverId:this.serverId,records:await this.read()};return JSON.stringify({...data,integritySha256:await jsonDigest(data)},null,2);}
 async restoreBackup(json:string){
  if(new TextEncoder().encode(json).byteLength>5*1024*1024)throw new Error('Arquivo excede 5 MiB.');
  const raw=JSON.parse(json) as Record<string,unknown>;
  if(!raw||raw.format!=='atlas-liabilities-local'||raw.version!==1||raw.ownerId!==this.ownerId||raw.serverId!==this.serverId||Object.keys(raw).sort().join(',')!=='format,integritySha256,ownerId,records,serverId,version')throw new Error('Conta, servidor ou formato incompatível.');
  const {integritySha256,...data}=raw;if(await jsonDigest(data)!==integritySha256)throw new Error('Integridade inválida.');
  const records=validateLiabilities(raw.records);
  return this.update(old=>{if(old.length&&JSON.stringify(old)!==JSON.stringify(records))throw new Error('Destino não está vazio nem idêntico. Nenhum dado foi substituído.');return records;});
 }
 close(){this.db.close();}
}
