import {expect,it} from 'vitest';
import {encryptPackage,decryptPackage} from '../src/application/encrypted-package';
import {createBackupPackage} from '../src/application/complete-backup';
it('criptografa o pacote completo, rejeita senha errada, alterações e outro proprietário',async()=>{
 const owner=crypto.randomUUID(),server='local',password='synthetic-password-for-test';
 const raw=await createBackupPackage(owner,server,{finance:'{}',liabilities:'{}',budget:null,localBudget:'{}',bankReconciliations:'{}',assets:'[]',billPayments:'[]'});
 const encrypted=await encryptPackage(raw,password,owner,server);
 expect(encrypted).not.toContain(owner);expect(encrypted).not.toContain(password);
 expect(await decryptPackage(encrypted,password,owner,server)).toBe(raw);
 await expect(decryptPackage(encrypted,'wrong-password-here',owner,server)).rejects.toThrow(/Senha incorreta/);
 await expect(decryptPackage(encrypted,password,crypto.randomUUID(),server)).rejects.toThrow(/incompatível/);
 const tampered=JSON.parse(encrypted);tampered.ciphertext=(tampered.ciphertext[0]==='A'?'B':'A')+tampered.ciphertext.slice(1);
 await expect(decryptPackage(JSON.stringify(tampered),password,owner,server)).rejects.toThrow();
 await expect(encryptPackage(raw,'short',owner,server)).rejects.toThrow();
},15_000);
