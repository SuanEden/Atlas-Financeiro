import {prepareRecovery} from '../application/recovery-preflight';
import {validateSyncBackup} from '../sync/local-sync-store';
import {isFactoryGeneration} from '../auth/session-policy';
export const RESET_CONFIRMATION='RESTAURAR NEXO BANK';
export interface ResetIntentEvidence {requestId:string;backupDigest:string;revision:string}
export interface ResetIntentStatus {executionEnabled:false;request:(ResetIntentEvidence&{requestedAt:string;status:'pending_review'})|null}
export function validateResetIntentStatus(raw:unknown):ResetIntentStatus{
 if(!raw||typeof raw!=='object')throw new Error('Resposta de restauração inválida.');
 const r=raw as ResetIntentStatus;
 if(r.executionEnabled!==false||!('request' in r))throw new Error('Resposta de restauração inválida.');
 if(r.request!==null){const q=r.request;if(!q||!isFactoryGeneration(q.requestId)||typeof q.backupDigest!=='string'||!/^[0-9a-f]{64}$/.test(q.backupDigest)||typeof q.revision!=='string'||!/^(0|[1-9][0-9]{0,17})$/.test(q.revision)||q.status!=='pending_review'||!Number.isFinite(Date.parse(q.requestedAt)))throw new Error('Solicitação inválida.');}
 return r;
}
export async function validateResetBackup(raw:string,owner:string,server:string){
 const p=await prepareRecovery(raw,owner,server),root=JSON.parse(raw);
 if(root.version!==3||!p.sections.finance||!p.sections.planning||!p.sections.organization)throw new Error('Use o pacote consolidado atual.');
 const copy=await validateSyncBackup(p.sections.finance,owner,server);
 if(copy.meta.binding!=='active'||copy.pending.some(row=>row.status!=='resolved'))throw new Error('Resolva as pendências da base antes de solicitar restauração.');
 return {backupDigest:root.integritySha256 as string,revision:copy.meta.cursor};
}

/** Password mismatch must explain the disabled button rather than look like a broken form. */
export function resetBackupPasswordError(password:string,repeat:string):string|null{
 if(password.length<12)return 'A senha precisa ter pelo menos 12 caracteres.';
 if(password.length>256)return 'Use no máximo 256 caracteres.';
 if(password!==repeat)return 'As duas senhas precisam ser iguais.';
 return null;
}

/** A stalled read must not trap the form. Late results are ignored by the caller. */
export async function withResetReadDeadline<T>(work:()=>Promise<T>,ms:number,label:string):Promise<T>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([Promise.resolve().then(work),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+': tempo limite excedido. Tente novamente; nenhum dado foi apagado.')),ms);})]);}
 finally{if(timer!==undefined)clearTimeout(timer);}
}
