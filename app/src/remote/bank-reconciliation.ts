import {jsonDigest} from '../sync/protocol';
import {bankImportEventId,type BankImportCandidate} from '../application';
import {assertEntityId,assertIsoDate,type LocalFinancialState} from '../domain';
import {possibleManualMatches} from './bank-auto-import';

export interface BankReconciliation {bankId:string;eventId:string;accountId:string;date:string;amountCents:string;kind:'income'|'expense'}
const key=(owner:string,scope:string)=>'atlas:bank-reconciliation:v1:'+scope+':'+owner;
export function readBankReconciliations(storage:Storage,owner:string,scope:string):BankReconciliation[]{
 const raw=storage.getItem(key(owner,scope));if(!raw)return [];
 return validateBankReconciliations(JSON.parse(raw));
}
export function validateBankReconciliations(rows:unknown):BankReconciliation[]{
 if(!Array.isArray(rows)||rows.length>10000)throw new Error('Registro de conciliação inválido.');
 const bankIds=new Set<string>(),eventIds=new Set<string>();
 for(const value of rows){
  if(!value||typeof value!=='object')throw new Error('Vínculo inválido.');
  const row=value as BankReconciliation;
  assertEntityId(row.bankId);assertIsoDate(row.date);
  if(typeof row.eventId!=='string'||!row.eventId||typeof row.accountId!=='string'||!row.accountId||typeof row.amountCents!=='string'||!/^[1-9][0-9]{0,10}$/.test(row.amountCents)||!['income','expense'].includes(row.kind)||bankIds.has(row.bankId)||eventIds.has(row.eventId))throw new Error('Histórico de conciliação inválido.');
  bankIds.add(row.bankId);eventIds.add(row.eventId);
 }
 return rows as BankReconciliation[];
}
export async function reconcileExistingBankEvent(storage:Storage,owner:string,scope:string,candidate:BankImportCandidate,accountId:string,eventId:string,state:LocalFinancialState):Promise<void>{
 const bankId=await bankImportEventId(owner,candidate.externalKey);
 if(state.events.some(e=>e.id===bankId))throw new Error('Esta movimentação já foi importada.');
 const event=possibleManualMatches(candidate,state,accountId,owner).find(e=>e.id===eventId);
 if(!event||event.status!=='confirmed'||state.settlements.filter(s=>s.userId===owner&&s.eventId===eventId).reduce((a,s)=>a+s.amountCents,0n)!==candidate.amountCents)throw new Error('Vincule somente um lançamento confirmado e integralmente liquidado.');
 const rows=readBankReconciliations(storage,owner,scope);
 if(rows.some(r=>r.bankId===bankId||r.eventId===eventId))throw new Error('Movimentação ou lançamento já vinculado neste dispositivo.');
 const row:BankReconciliation={bankId,eventId,accountId,date:candidate.date,amountCents:candidate.amountCents.toString(),kind:candidate.kind};
 storage.setItem(key(owner,scope),JSON.stringify([...rows,row]));
}
export async function filterReconciledCandidates(storage:Storage,owner:string,scope:string,candidates:readonly BankImportCandidate[],state:LocalFinancialState,accountId:string){
 const rows=readBankReconciliations(storage,owner,scope),remaining:BankImportCandidate[]=[];let linked=0;
 for(const candidate of candidates){
  const bankId=await bankImportEventId(owner,candidate.externalKey),row=rows.find(r=>r.bankId===bankId);
  if(!row){remaining.push(candidate);continue;}
  if(row.accountId!==accountId||row.amountCents!==candidate.amountCents.toString()||row.date!==candidate.date||row.kind!==candidate.kind||!possibleManualMatches(candidate,state,accountId,owner).some(e=>e.id===row.eventId&&e.status==='confirmed')||state.settlements.filter(s=>s.userId===owner&&s.eventId===row.eventId).reduce((a,s)=>a+s.amountCents,0n)!==candidate.amountCents)throw new Error('Uma conciliação local diverge da base atual. Nenhuma nova importação foi autorizada; confira o lançamento vinculado.');
  linked++;
 }
 return {remaining,linked};
}

export interface BankReconciliationPort {read():Promise<BankReconciliation[]>;append(row:BankReconciliation):Promise<BankReconciliation[]>}
const equal=(a:BankReconciliation,b:BankReconciliation)=>a.bankId===b.bankId&&a.eventId===b.eventId&&a.accountId===b.accountId&&a.date===b.date&&a.amountCents===b.amountCents&&a.kind===b.kind;
export function mergeBankReconciliations(local:BankReconciliation[],remote:BankReconciliation[]):BankReconciliation[]{
 const result=[...validateBankReconciliations(local)];
 for(const row of validateBankReconciliations(remote)){
  const existing=result.find(x=>x.bankId===row.bankId||x.eventId===row.eventId);
  if(existing){if(!equal(existing,row))throw new Error('Conflito de conciliação entre dispositivos. Nenhum vínculo foi substituído.');continue;}
  result.push(row);
 }
 return validateBankReconciliations(result);
}
export async function syncBankReconciliations(storage:Storage,owner:string,scope:string,port:BankReconciliationPort,canRead:()=>boolean,canSend:()=>boolean){
 const run=async()=>{
  if(!canRead())throw new Error('Sessão não autorizada para conferir vínculos.');
  let remote=validateBankReconciliations(await port.read());
  if(!canRead())throw new Error('A sessão mudou.');
  const save=()=>{const merged=mergeBankReconciliations(readBankReconciliations(storage,owner,scope),remote);storage.setItem(key(owner,scope),JSON.stringify(merged));return merged;};
  const merged=save();
  if(canSend())for(const row of merged){
   if(remote.some(x=>equal(x,row)))continue;
   if(!canRead()||!canSend())break;
   const next=validateBankReconciliations(await port.append(row));
   if(!canRead())throw new Error('A sessão mudou.');
   if(!next.some(x=>equal(x,row))||remote.some(x=>!next.some(y=>equal(x,y))))throw new Error('A nuvem não confirmou o histórico de conciliação.');
   remote=next;save();
  }
  const current=readBankReconciliations(storage,owner,scope);
  return {total:current.length,pending:current.filter(x=>!remote.some(y=>equal(x,y))).length};
 };
 return typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('atlas-bank-reconciliation:'+scope+':'+owner,run):run();
}

/** Auxiliary backup is owner/server scoped; restoring never grants automatic import consent. */
export async function exportBankReconciliationBackup(storage:Storage,owner:string,scope:string){
 const data={format:'atlas-bank-reconciliation',version:1,ownerId:owner,serverId:scope,rows:readBankReconciliations(storage,owner,scope)};
 return JSON.stringify({...data,integritySha256:await jsonDigest(data)},null,2);
}
export async function validateBankReconciliationBackup(json:string,owner:string,scope:string){
 if(new TextEncoder().encode(json).byteLength>5*1024*1024)throw new Error('Arquivo excede 5 MiB.');
 const raw=JSON.parse(json) as Record<string,unknown>;
 if(!raw||Object.keys(raw).sort().join(',')!=='format,integritySha256,ownerId,rows,serverId,version'||raw.format!=='atlas-bank-reconciliation'||raw.version!==1||raw.ownerId!==owner||raw.serverId!==scope)throw new Error('Conta, servidor ou formato incompatível.');
 const {integritySha256,...data}=raw;
 if(await jsonDigest(data)!==integritySha256)throw new Error('Integridade do arquivo inválida.');
 const rows=validateBankReconciliations(raw.rows);
 for(const row of rows){assertEntityId(row.eventId);assertEntityId(row.accountId);}
 return rows;
}
export async function restoreBankReconciliationBackup(storage:Storage,owner:string,scope:string,json:string,readState:()=>Promise<LocalFinancialState>){
 const rows=await validateBankReconciliationBackup(json,owner,scope);
 const run=async()=>{
  const state=await readState();
  validateBankBackupReferences(rows,owner,state);
  const local=readBankReconciliations(storage,owner,scope),merged=mergeBankReconciliations(local,rows);
  storage.setItem(key(owner,scope),JSON.stringify(merged));return merged.length-local.length;
 };
 return typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('atlas-bank-reconciliation:'+scope+':'+owner,run):run();
}

/** Pure backup rehearsal: validates references without taking any live workspace lock. */
export function validateBankBackupReferences(rows:BankReconciliation[],owner:string,state:LocalFinancialState):void{
  for(const row of rows){
   const event=state.events.find(e=>e.id===row.eventId&&e.userId===owner);
   if(!event||event.accountId!==row.accountId||event.kind!==row.kind||event.source!=='manual'||event.status!=='confirmed'||event.reversesEventId||event.recurrenceJson||event.amountCents.toString()!==row.amountCents||state.events.some(e=>e.id===row.bankId||e.reversesEventId===event.id||e.replacesEventId===event.id))throw new Error('Um vínculo não corresponde à base financeira ativa. Nenhum dado foi alterado.');
   const settlements=state.settlements.filter(s=>s.eventId===event.id&&s.userId===owner);
   if(settlements.reduce((a,s)=>a+s.amountCents,0n)!==event.amountCents||!(event.competenceDate===row.date||event.dueDate===row.date||settlements.some(s=>s.paymentDate===row.date||s.settlementDate===row.date)))throw new Error('Liquidação ou data incompatível com o vínculo. Nenhum dado foi alterado.');
  }
}
