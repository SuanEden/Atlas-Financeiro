import Dexie,{type EntityTable} from 'dexie';
import {assertEntityId} from '../domain';
import {jsonDigest} from '../sync/protocol';
import {rehearseRecovery} from './recovery-preflight';
import {verifyRecoveryPersistence} from './recovery-persistence';
export type RecoverySummary=Awaited<ReturnType<typeof rehearseRecovery>>;
type Generation={id:string;scope:string;createdAt:string;digest:string;json:string;summary:RecoverySummary};
export type RecoveryGeneration=Omit<Generation,'json'>;
type Selection={scope:string;current?:string;previous?:string;revision?:string};
export type RecoverySelection={current:RecoveryGeneration;previous?:RecoveryGeneration};
export type RecoverySelectionSnapshot={revision:string|null;selection:RecoverySelection|null};
// Existing v2 rows remain readable. A cleared pointer is a tombstone with a new token,
// so a stale tab cannot exploit a select/clear/select (ABA) transition.
function selectionRevision(row:Selection|undefined):string|null{return row?row.revision??('legacy:'+String(row.current??'')+':'+String(row.previous??'')):null;}
function assertSelectionRevision(row:Selection|undefined,expected:string|null){if(selectionRevision(row)!==expected)throw new Error('A seleção mudou em outra aba. Consulte novamente antes de continuar.');}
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
 async selectionSnapshot():Promise<RecoverySelectionSnapshot>{
  const selected=await this.db.selections.get(this.scope),revision=selectionRevision(selected);
  let selection:RecoverySelection|null=null;
  if(selected?.current){
   const current=this.metadata(await this.verified(selected.current));
   selection=selected.previous?{current,previous:this.metadata(await this.verified(selected.previous))}:{current};
  }
  assertSelectionRevision(await this.db.selections.get(this.scope),revision);
  return {revision,selection};
 }
 async selection():Promise<RecoverySelection|null>{return (await this.selectionSnapshot()).selection;}
 /** Reconstruct all present modules before moving the isolated pointer.
  * Validation is outside IDB; compare the exact candidate and observed pointer in one transaction.
  * No active financial workspace, sync identity, or server is switched here. */
 async select(id:string,expectedRevision?:string|null):Promise<void>{
  const observed=await this.db.selections.get(this.scope);
  const expected=expectedRevision===undefined?selectionRevision(observed):expectedRevision;
  assertSelectionRevision(observed,expected);
  if(observed?.current===id)return;
  const candidate=await this.verified(id);
  await verifyRecoveryPersistence(candidate.json,this.owner,this.server);
  await this.db.transaction('rw',this.db.generations,this.db.selections,async()=>{
   const old=await this.db.selections.get(this.scope);
   assertSelectionRevision(old,expected);
   const row=await this.db.generations.get(id);
   if(!row||row.scope!==this.scope||row.digest!==candidate.digest||row.json!==candidate.json)throw new Error('A geração mudou durante a conferência.');
   await this.db.selections.put({scope:this.scope,current:id,revision:crypto.randomUUID(),...(old?.current?{previous:old.current}:{})});
  });
 }
 async rollback(expectedRevision?:string|null):Promise<void>{
  const old=await this.db.selections.get(this.scope);
  const expected=expectedRevision===undefined?selectionRevision(old):expectedRevision;
  assertSelectionRevision(old,expected);
  if(!old?.current||!old.previous)throw new Error('Não existe geração anterior para reverter.');
  const candidate=await this.verified(old.previous);
  await verifyRecoveryPersistence(candidate.json,this.owner,this.server);
  await this.db.transaction('rw',this.db.generations,this.db.selections,async()=>{
   const current=await this.db.selections.get(this.scope);
   assertSelectionRevision(current,expected);
   const row=await this.db.generations.get(candidate.id);
   if(!current?.current||current.current!==old.current||current.previous!==old.previous||!row||row.scope!==this.scope||row.digest!==candidate.digest||row.json!==candidate.json)throw new Error('A seleção mudou durante a conferência.');
   await this.db.selections.put({scope:this.scope,current:candidate.id,previous:current.current,revision:crypto.randomUUID()});
  });
 }
 async clearSelection(expectedRevision?:string|null):Promise<void>{
  const observed=await this.db.selections.get(this.scope);
  const expected=expectedRevision===undefined?selectionRevision(observed):expectedRevision;
  await this.db.transaction('rw',this.db.selections,async()=>{
   const current=await this.db.selections.get(this.scope);
   assertSelectionRevision(current,expected);
   // Keep a revision even when the selection is cleared.
   await this.db.selections.put({scope:this.scope,revision:crypto.randomUUID()});
  });
 }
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
