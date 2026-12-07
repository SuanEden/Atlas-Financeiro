import Dexie,{type EntityTable} from 'dexie';
import {assertEntityId} from '../domain';
import {jsonDigest} from '../sync/protocol';
import {rehearseRecovery} from './recovery-preflight';
import {verifyRecoveryPersistence} from './recovery-persistence';
export type RecoverySummary=Awaited<ReturnType<typeof rehearseRecovery>>;
type Generation={id:string;scope:string;createdAt:string;digest:string;json:string;summary:RecoverySummary};
export type RecoveryGeneration=Omit<Generation,'json'>;
type Selection={scope:string;current:string;previous?:string};
export type RecoverySelection={current:RecoveryGeneration;previous?:RecoveryGeneration};
class RecoveryDB extends Dexie{
 generations!:EntityTable<Generation,'id'>;
 selections!:EntityTable<Selection,'scope'>;
 constructor(){super('atlas-financeiro:recovery-generations:v1');this.version(1).stores({generations:'&id,scope'});this.version(2).stores({generations:'&id,scope',selections:'&scope'});}
}
/** Isolated recovery laboratory. Selection/rollback never change the financial workspace, local owner, sync engine or cloud. */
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
 async verifyPersistence(id:string){return verifyRecoveryPersistence(await this.read(id),this.owner,this.server);}
 private async verified(id:string):Promise<Generation>{
  const row=await this.db.generations.get(id);
  if(!row||row.scope!==this.scope)throw new Error('Geração não encontrada neste contexto.');
  if(await jsonDigest(row.json)!==row.digest)throw new Error('Integridade da geração inválida.');
  return {...row,summary:await rehearseRecovery(row.json,this.owner,this.server)};
 }
 private metadata(row:Generation):RecoveryGeneration{const {json:_json,...meta}=row;return meta;}
 async selection():Promise<RecoverySelection|null>{
  const selected=await this.db.selections.get(this.scope);
  if(!selected)return null;
  const current=this.metadata(await this.verified(selected.current));
  if(!selected.previous)return {current};
  return {current,previous:this.metadata(await this.verified(selected.previous))};
 }
 /** Validate outside the IDB transaction, then compare the exact candidate inside it.
  * Selection and previous pointer commit together or not at all. */
 async select(id:string):Promise<void>{
  const candidate=await this.verified(id);
  await this.db.transaction('rw',this.db.generations,this.db.selections,async()=>{
   const row=await this.db.generations.get(id);
   if(!row||row.scope!==this.scope||row.digest!==candidate.digest||row.json!==candidate.json)throw new Error('A geração mudou durante a conferência.');
   const old=await this.db.selections.get(this.scope);
   if(old?.current===id)return;
   await this.db.selections.put(old?{scope:this.scope,current:id,previous:old.current}:{scope:this.scope,current:id});
  });
 }
 async rollback():Promise<void>{
  const old=await this.db.selections.get(this.scope);
  if(!old?.previous)throw new Error('Não existe geração anterior para reverter.');
  const candidate=await this.verified(old.previous);
  await this.db.transaction('rw',this.db.generations,this.db.selections,async()=>{
   const current=await this.db.selections.get(this.scope);
   const row=await this.db.generations.get(candidate.id);
   if(!current||current.current!==old.current||current.previous!==old.previous||!row||row.scope!==this.scope||row.digest!==candidate.digest||row.json!==candidate.json)throw new Error('A seleção mudou durante a conferência.');
   await this.db.selections.put({scope:this.scope,current:candidate.id,previous:old.current});
  });
 }
 async clearSelection():Promise<void>{await this.db.selections.delete(this.scope);}
 async remove(id:string):Promise<void>{
  await this.db.transaction('rw',this.db.generations,this.db.selections,async()=>{
   const row=await this.db.generations.get(id);
   if(!row||row.scope!==this.scope)throw new Error('Geração não encontrada neste contexto.');
   const selected=await this.db.selections.get(this.scope);
   if(selected?.current===id||selected?.previous===id)throw new Error('Encerre o ensaio antes de remover uma geração selecionada.');
   await this.db.generations.delete(id);
  });
 }
 close(){this.db.close();}
}
