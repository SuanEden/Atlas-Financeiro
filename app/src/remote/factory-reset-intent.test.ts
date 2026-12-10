import {expect,it} from 'vitest';
import {resetBackupPasswordError,validateResetIntentStatus,withResetReadDeadline} from './factory-reset-intent';
it('aceita apenas protocolos pendentes, nunca a execução destrutiva',()=>{
 const request={requestId:crypto.randomUUID(),backupDigest:'a'.repeat(64),revision:'123',requestedAt:new Date().toISOString(),status:'pending_review'};
 expect(validateResetIntentStatus({executionEnabled:false,request})).toEqual({executionEnabled:false,request});
 expect(validateResetIntentStatus({executionEnabled:false,request:null}).request).toBeNull();
 for(const value of [{executionEnabled:true,request},{executionEnabled:false,request:{...request,revision:'-1'}},{executionEnabled:false,request:{...request,backupDigest:'invalid'}},{executionEnabled:false,request:{...request,status:'completed'}},{}])expect(()=>validateResetIntentStatus(value)).toThrow();
});

it('explica as condições de liberação do backup',()=>{
 expect(resetBackupPasswordError('','')).toMatch(/12 caracteres/);
 expect(resetBackupPasswordError('senha-de-teste','senha-diferente')).toMatch(/iguais/);
 expect(resetBackupPasswordError('a'.repeat(257),'a'.repeat(257))).toMatch(/256/);
 expect(resetBackupPasswordError('senha-de-teste','senha-de-teste')).toBeNull();
});

it('libera o formulário quando uma leitura não termina',async()=>{
 await expect(withResetReadDeadline(()=>new Promise<never>(()=>{}),5,'Backup')).rejects.toThrow(/tempo limite/);
 await expect(withResetReadDeadline(async()=>42,100,'Backup')).resolves.toBe(42);
});
