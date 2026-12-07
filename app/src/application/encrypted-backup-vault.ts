import Dexie,{type EntityTable} from 'dexie';
import {assertEntityId} from '../domain';
import {jsonDigest} from '../sync/protocol';
import {encryptPackage,decryptPackage,MAX_ENCRYPTED_PACKAGE_BYTES} from './encrypted-package';
import {rehearseRecovery} from './recovery-preflight';
export const BACKUP_INTERVAL_MS=24*60*60*1000;
export const BACKUP_RETENTION=3;
type Row={id:string;scope:string;createdAt:number;digest:string;ciphertext:string};
export type EncryptedCopy=Pick<Row,'id'|'createdAt'>;
class VaultDB extends Dexie{
 copies!:EntityTable<Row,'id'>;
 constructor(){super('atlas-financeiro:encrypted-backup-vault:v1');this.version(1).stores({copies:'&id,scope'});}
}
const newest=(a:Row,b:Row)=>b.createdAt-a.createdAt||b.id.localeCompare(a.id);
/** Only encrypted envelopes are stored. No key, password or plaintext is persisted.
 * Retention changes and the new ciphertext commit in the same IDB transaction. */
export class EncryptedBackupVault{
 private db=new VaultDB();
 readonly scope:string;
 constructor(readonly owner:string,readonly server:string,private now=Date.now){
  assertEntityId(owner);if(!/^[a-z0-9.-]{1,100}$/.test(server))throw new Error('Contexto inválido.');
  this.scope=server+':'+owner;
 }
 async list():Promise<EncryptedCopy[]>{
  return (await this.db.copies.where('scope').equals(this.scope).toArray()).sort(newest).map(({id,createdAt})=>({id,createdAt}));
 }
 async due():Promise<boolean>{
  const latest=(await this.list())[0];return !latest||this.now()-latest.createdAt>=BACKUP_INTERVAL_MS;
 }
 async save(collect:()=>Promise<string>,password:string,canCommit:()=>boolean,force=false):Promise<EncryptedCopy|null>{
  if(!canCommit()||(!force&&!await this.due()))return null;
  const raw=await collect();if(!canCommit())return null;
  await rehearseRecovery(raw,this.owner,this.server);if(!canCommit())return null;
  const ciphertext=await encryptPackage(raw,password,this.owner,this.server);
  if(await decryptPackage(ciphertext,password,this.owner,this.server)!==raw)throw new Error('Conferência criptográfica divergente.');
  const digest=await jsonDigest(ciphertext);if(!canCommit())return null;
  return this.db.transaction('rw',this.db.copies,async()=>{
   const rows=(await this.db.copies.where('scope').equals(this.scope).toArray()).sort(newest);
   const createdAt=this.now();
   if(!canCommit()||(!force&&rows[0]&&createdAt-rows[0].createdAt<BACKUP_INTERVAL_MS))return null;
   if(!Number.isSafeInteger(createdAt)||createdAt<0||createdAt>8.64e15)throw new Error('Relógio inválido.');
   const row:Row={id:crypto.randomUUID(),scope:this.scope,createdAt,digest,ciphertext};
   await this.db.copies.add(row);
   // Always keep the newly verified copy, even if the system clock was adjusted.
   await this.db.copies.bulkDelete(rows.slice(BACKUP_RETENTION-1).map(r=>r.id));
   return {id:row.id,createdAt:row.createdAt};
  });
 }
 async read(id:string):Promise<string>{
  const row=await this.db.copies.get(id);
  if(!row||row.scope!==this.scope||typeof row.ciphertext!=='string'||row.ciphertext.length>MAX_ENCRYPTED_PACKAGE_BYTES||await jsonDigest(row.ciphertext)!==row.digest)throw new Error('Cópia não encontrada ou corrompida.');
  return row.ciphertext;
 }
 close(){this.db.close();}
}
