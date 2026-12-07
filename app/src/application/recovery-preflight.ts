import {inspectBackupPackage,restorePackageModule} from './complete-backup';
import {validateI2Backup} from '../backup/validate-i2-backup';
import {validateSyncBackup} from '../sync/local-sync-store';
import {validateLiabilities} from '../domain/liabilities';
import {jsonDigest} from '../sync/protocol';
import {restoreBankReconciliationBackup} from '../remote/bank-reconciliation';
import type {LocalFinancialState} from '../domain';
/** Read-only recovery rehearsal. All restoration writes target a disposable in-memory map.
 * It never opens the active database, activates a generation or sends anything to a server. */
export async function rehearseRecovery(json:string,owner:string,server:string){
 const s=await inspectBackupPackage(json,owner,server);
 if(!s.finance||!s.liabilities||!s.bankReconciliations)throw new Error('Pacote incompleto.');
 const format=JSON.parse(s.finance).format;
 let state:LocalFinancialState, pending:number;
 if(format==='atlas-financeiro-sync-backup'){
  const copy=await validateSyncBackup(s.finance,owner,server);
  state={...copy.projection,outbox:[]};pending=copy.pending.length;
 }else{
  const copy=validateI2Backup(s.finance);
  if(copy.userId!==owner||server!=='local')throw new Error('Base local incompatível com a conta ou servidor.');
  state=copy.state;pending=state.outbox.length;
 }
 const liability=JSON.parse(s.liabilities);
 if(!liability||liability.format!=='atlas-liabilities-local'||liability.version!==1||liability.ownerId!==owner||liability.serverId!==server||Object.keys(liability).sort().join(',')!=='format,integritySha256,ownerId,records,serverId,version')throw new Error('Histórico de obrigações incompatível.');
 const {integritySha256,...payload}=liability;
 if(await jsonDigest(payload)!==integritySha256)throw new Error('Integridade das obrigações inválida.');
 const records=validateLiabilities(liability.records);
 const map=new Map<string,string>();
 const storage={getItem:(key:string)=>map.get(key)??null,setItem:(key:string,value:string)=>{map.set(key,value);},removeItem:(key:string)=>{map.delete(key);}} as Storage;
 const assets=restorePackageModule(storage,owner,server,'assets',s,state);
 const links=restorePackageModule(storage,owner,server,'billPayments',s,state);
 const bank=await restoreBankReconciliationBackup(storage,owner,server,s.bankReconciliations,async()=>state);
 return {accounts:state.accounts.length,events:state.events.length,pending,liabilities:records.length,assets,links,bank,planning:!!s.planning,budgetPresent:!!s.budget};
}
