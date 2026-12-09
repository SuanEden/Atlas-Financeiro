import {eligibleBankAccounts} from '../application/bank-destination';
import {assertEntityId,assertIsoDate} from '../domain';

import {previewLinkedBankAccount,commitBankImportPreview,type BankLink,type ImportSource} from './bank-auto-import';
import {filterReconciledCandidates} from './bank-reconciliation';
const storageKey=(owner:string,scope:string)=>'atlas:approved-bank-imports:v1:'+scope+':'+owner;
export const bankImportChangedEvent='atlas:approved-bank-imports-changed';
export type ApprovedBankLink=BankLink&{strictDateCutoff:true};
export function readApprovedBankLinks(storage:Storage,owner:string,scope:string):ApprovedBankLink[]{
 const raw=storage.getItem(storageKey(owner,scope));if(!raw)return [];
 const rows:unknown=JSON.parse(raw);
 if(!Array.isArray(rows)||rows.length>20)throw new Error('Autorizações bancárias inválidas.');
 const bankAccounts=new Set<string>(),destinations=new Set<string>();
 for(const value of rows){
  if(!value||typeof value!=='object')throw new Error('Autorização inválida.');
  const row=value as ApprovedBankLink;
  assertEntityId(row.itemId);assertEntityId(row.pluggyAccountId);assertEntityId(row.atlasAccountId);assertIsoDate(row.activatedOn);
  if(row.strictDateCutoff!==true||row.activatedAt!==undefined||bankAccounts.has(row.pluggyAccountId)||destinations.has(row.atlasAccountId))throw new Error('Vínculos automáticos conflitantes.');
  bankAccounts.add(row.pluggyAccountId);destinations.add(row.atlasAccountId);
 }
 return rows as ApprovedBankLink[];
}
export function setApprovedBankLink(storage:Storage,owner:string,scope:string,link:ApprovedBankLink,allowed:ReadonlySet<string>){
 const rows=readApprovedBankLinks(storage,owner,scope);
 if(rows.some(r=>r.pluggyAccountId===link.pluggyAccountId||r.atlasAccountId===link.atlasAccountId))throw new Error('Já existe autorização para essa conta. Desative-a antes de vincular novamente.');
 // Validate the complete prospective history before modifying the saved settings.
 assertEntityId(link.itemId);assertEntityId(link.pluggyAccountId);assertEntityId(link.atlasAccountId);assertIsoDate(link.activatedOn);
 if(!allowed.has(link.itemId)||link.strictDateCutoff!==true||link.activatedAt!==undefined||rows.length>=20)throw new Error('Autorização inválida.');
 storage.setItem(storageKey(owner,scope),JSON.stringify([...rows,link]));
}
export function removeApprovedBankLink(storage:Storage,owner:string,scope:string,id:string){
 storage.setItem(storageKey(owner,scope),JSON.stringify(readApprovedBankLinks(storage,owner,scope).filter(r=>r.pluggyAccountId!==id)));
}
export async function runApprovedBankImports(storage:Storage,owner:string,scope:string,source:ImportSource,canRun:()=>boolean,allowed:ReadonlySet<string>){
 let imported=0;
 const links=readApprovedBankLinks(storage,owner,scope);
 for(const link of links){
  if(!allowed.has(link.itemId))throw new Error('Conexão não autorizada pelo gateway. Revise o vínculo.');
  const active=()=>canRun()&&readApprovedBankLinks(storage,owner,scope).some(r=>r.itemId===link.itemId&&r.pluggyAccountId===link.pluggyAccountId&&r.atlasAccountId===link.atlasAccountId&&r.activatedOn===link.activatedOn);
  if(!active())break;
  const state=await source.readState();
  if(!eligibleBankAccounts(state,owner).some(a=>a.id===link.atlasAccountId))throw new Error('Conta de destino indisponível. Desative ou revise a autorização.');
  const guarded:ImportSource={...source,execute:async command=>{if(!active())throw new Error('Autorização de importação revogada.');await source.execute(command);}};
  const preview=await previewLinkedBankAccount(link,guarded);
  const current=await source.readState();
  const filtered=await filterReconciledCandidates(storage,owner,scope,preview.candidates,current,link.atlasAccountId);
  if(!active())break;
  // Same-day activation is intentionally excluded; future dates are never posted.
  imported+=await commitBankImportPreview(link,filtered.remaining.filter(c=>c.date<=source.context.today()),guarded);
 }
 return imported;
}
