import 'fake-indexeddb/auto';
import {expect,it} from 'vitest';
import {EncryptedBackupVault,BACKUP_INTERVAL_MS} from '../src/application/encrypted-backup-vault';
import {createBackupPackage} from '../src/application/complete-backup';
import {decryptPackage} from '../src/application/encrypted-package';
import {serializeLocalBackup} from '../src/backup/local-backup';
import {jsonDigest} from '../src/sync/protocol';
it('mantém três cópias cifradas, verifica contexto, intervalo e cancelamento sem apagar a anterior',async()=>{
 const owner=crypto.randomUUID(),server='local',password='synthetic-password-backup';
 let now=Date.now();
 const vault=new EncryptedBackupVault(owner,server,()=>now),other=new EncryptedBackupVault(crypto.randomUUID(),server);
 const liability={format:'atlas-liabilities-local',version:1,ownerId:owner,serverId:server,records:[]};
 const bank={format:'atlas-bank-reconciliation',version:1,ownerId:owner,serverId:server,rows:[]};
 const raw=await createBackupPackage(owner,server,{finance:serializeLocalBackup({accounts:[],categories:[],events:[],settlements:[],postings:[],outbox:[]},owner),liabilities:JSON.stringify({...liability,integritySha256:await jsonDigest(liability)}),budget:null,localBudget:'{"format":"atlas-budget-v2","localHistory":[]}',bankReconciliations:JSON.stringify({...bank,integritySha256:await jsonDigest(bank)}),assets:'[]',billPayments:'[]'});
 try{
  const first=await vault.save(async()=>raw,password,()=>true);expect(first).not.toBeNull();
  const ciphertext=await vault.read(first!.id);expect(ciphertext).not.toContain(owner);expect(ciphertext).not.toContain(password);
  expect(await decryptPackage(ciphertext,password,owner,server)).toBe(raw);
  expect(await other.list()).toEqual([]);await expect(other.read(first!.id)).rejects.toThrow();
  expect(await vault.save(async()=>{throw new Error('not due');},password,()=>true)).toBeNull();
  now+=BACKUP_INTERVAL_MS;
  expect(await vault.save(async()=>raw,password,()=>false)).toBeNull();
  await expect(vault.save(async()=>'{invalid',password,()=>true)).rejects.toThrow();
  expect(await vault.list()).toEqual([first]);
  for(let i=0;i<3;i++){now+=BACKUP_INTERVAL_MS;expect(await vault.save(async()=>raw,password,()=>true)).not.toBeNull();}
  expect(await vault.list()).toHaveLength(3);await expect(vault.read(first!.id)).rejects.toThrow();
  const reopened=new EncryptedBackupVault(owner,server);try{expect(await reopened.list()).toEqual(await vault.list());}finally{reopened.close();}
 }finally{vault.close();other.close();}
},30_000);
