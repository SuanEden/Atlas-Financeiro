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
