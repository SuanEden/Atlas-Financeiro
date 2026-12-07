import Dexie,{type EntityTable} from 'dexie';
import {assertEntityId} from '../domain';
import {jsonDigest} from '../sync/protocol';
import {rehearseRecovery} from './recovery-preflight';
export type RecoverySummary=Awaited<ReturnType<typeof rehearseRecovery>>;
type Generation={id:string;scope:string;createdAt:string;digest:string;json:string;summary:RecoverySummary};
export type RecoveryGeneration=Omit<Generation,'json'>;
class RecoveryDB extends Dexie{
 generations!:EntityTable<Generation,'id'>;
 constructor(){super('atlas-financeiro:recovery-generations:v1');this.version(1).stores({generations:'&id,scope'});}
}
/** Isolated recovery candidates. This store is never used by the active workspace or sync engine. */
export class RecoveryGenerations{
 private db=new RecoveryDB();
 readonly scope:string;
 constructor(readonly owner:string,readonly server:string){assertEntityId(owner);if(!/^[a-z0-9.-]{1,100}$/.test(server))throw new Error('Contexto inválido.');this.scope=server+':'+owner;}
 async list():Promise<RecoveryGeneration[]>{
  const rows=await this.db.generations.where('scope').equals(this.scope).toArray();
  return rows.map(({json:_json,...row})=>row).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 }
 async stage(json:string):Promise<RecoveryGeneration>{
  const summary=await rehearseRecovery(json,this.owner,this.server);
  const digest=await jsonDigest(json);
  return this.db.transaction('rw',this.db.generations,async()=>{
   const rows=await this.db.generations.where('scope').equals(this.scope).toArray();
   const existing=rows.find(row=>row.digest===digest&&row.json===json);
   if(existing){const {json:_json,...meta}=existing;return meta;}
   if(rows.length>=3)throw new Error('Limite de três gerações. Exporte e remova manualmente uma cópia antiga.');
   const row:Generation={id:crypto.randomUUID(),scope:this.scope,createdAt:new Date().toISOString(),digest,json,summary};
   await this.db.generations.add(row);
   const {json:_json,...meta}=row;return meta;
  });
 }
 async read(id:string):Promise<string>{
  const row=await this.db.generations.get(id);
  if(!row||row.scope!==this.scope)throw new Error('Geração não encontrada neste contexto.');
  if(await jsonDigest(row.json)!==row.digest)throw new Error('Integridade da geração inválida.');
  await rehearseRecovery(row.json,this.owner,this.server);
  return row.json;
 }
 async remove(id:string):Promise<void>{
  await this.db.transaction('rw',this.db.generations,async()=>{const row=await this.db.generations.get(id);if(!row||row.scope!==this.scope)throw new Error('Geração não encontrada neste contexto.');await this.db.generations.delete(id);});
 }
 close(){this.db.close();}
}
