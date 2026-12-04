import {bankImportEventId,type BankImportCandidate} from '../application';
import type {LocalFinancialState} from '../domain';
import {possibleManualMatches} from './bank-auto-import';

export interface BankReconciliation {bankId:string;eventId:string;accountId:string;date:string;amountCents:string;kind:'income'|'expense'}
const key=(owner:string,scope:string)=>'atlas:bank-reconciliation:v1:'+scope+':'+owner;
export function readBankReconciliations(storage:Storage,owner:string,scope:string):BankReconciliation[]{
 const raw=storage.getItem(key(owner,scope));if(!raw)return [];
 const rows:unknown=JSON.parse(raw);if(!Array.isArray(rows))throw new Error('Registro local de conciliação inválido.');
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
