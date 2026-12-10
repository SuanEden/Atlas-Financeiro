import {organizationStorageEntries} from './organization-backup';
import {validateBudgetBackup} from './budget-sync';
import {assertEntityId,sumCents} from '../domain';
import type {FinancialPlan} from '../planning/model';
import {inspectBackupPackage,restorePackageModule} from './complete-backup';
import {validateI2Backup} from '../backup/validate-i2-backup';
import {validateSyncBackup} from '../sync/local-sync-store';
import {validateLiabilities} from '../domain/liabilities';
import {jsonDigest} from '../sync/protocol';
import {validateBankReconciliationBackup,validateBankBackupReferences} from '../remote/bank-reconciliation';
import type {LocalFinancialState} from '../domain';
/** Read-only recovery rehearsal. All restoration writes target a disposable in-memory map.
 * It never opens the active database, activates a generation or sends anything to a server. */
export async function prepareRecovery(json:string,owner:string,server:string){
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
 const bankRows=await validateBankReconciliationBackup(s.bankReconciliations,owner,server);
 validateBankBackupReferences(bankRows,owner,state);
 storage.setItem('atlas:bank-reconciliation:v1:'+server+':'+owner,JSON.stringify(bankRows));
 const bank=bankRows.length;
 const local=JSON.parse(s.localBudget!);
 if(!local||local.format!=='atlas-budget-v2'||Object.keys(local).sort().join(',')!=='format,localHistory'||!Array.isArray(local.localHistory)||local.localHistory.length>50000)throw new Error('Histórico local de orçamento inválido.');
 for(const row of local.localHistory){
  if(!row||typeof row!=='object'||Object.keys(row).sort().join(',')!=='categoryId,limitCents,month,recordedAt'||typeof row.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(row.month)||typeof row.recordedAt!=='string'||!Number.isFinite(Date.parse(row.recordedAt))||!(row.limitCents===null||(typeof row.limitCents==='string'&&/^[1-9]\d{0,10}$/.test(row.limitCents))))throw new Error('Revisão de orçamento local inválida.');
  assertEntityId(row.categoryId);
 }
 storage.setItem('atlas:budget-draft:v1:'+encodeURIComponent(server)+':'+owner,JSON.stringify(local.localHistory));
 if(s.organization){for(const [key,value] of organizationStorageEntries(JSON.parse(s.organization),server+':'+owner))storage.setItem(key,value);}
 const cloud=s.budget?await validateBudgetBackup(s.budget,owner,server):null;
 const categoryIds=new Set(state.categories.map(c=>c.id));
 const missingBudgetReferences=[...local.localHistory,...(cloud?.confirmed??[]),...(cloud?.pending??[]),...(cloud?.dismissed??[])].filter(row=>!categoryIds.has(row.categoryId)).length;
 const accountIds=new Set(state.accounts.map(a=>a.id));
 const eventIds=new Set(state.events.map(e=>e.id));
 const plan=s.planning?JSON.parse(s.planning) as FinancialPlan:null;
 const missingPlanningReferences=plan?plan.goals.flatMap(g=>g.allocations).filter(a=>!accountIds.has(a.accountId)).length+plan.recurrences.filter(r=>r.categoryId!==null&&!categoryIds.has(r.categoryId)).length+plan.rules.filter(r=>!categoryIds.has(r.categoryId)).length+plan.accountPreferences.filter(p=>!accountIds.has(p.accountId)).length+plan.obligations.filter(o=>o.linkedEventId!==null&&!eventIds.has(o.linkedEventId)).length+(plan.eventNecessities??[]).filter(n=>!eventIds.has(n.eventId)).length+plan.shared.filter(r=>r.linkedExpenseId&&!eventIds.has(r.linkedExpenseId)).length+plan.shared.flatMap(r=>r.contributions).filter(c=>!c.canceledAt&&c.linkedEventId&&!eventIds.has(c.linkedEventId)).length:0;
 // Monetary values remain exact integer centavos, serialized without floating-point conversion.
 const totalCents=sumCents(state.postings.map(p=>p.amountCents)).toString();
 const summary={totalCents,missingPlanningReferences,localBudgets:local.localHistory.length,cloudBudgets:(cloud?.confirmed?.length??0)+(cloud?.pending.length??0)+(cloud?.dismissed.length??0),missingBudgetReferences,accounts:state.accounts.length,events:state.events.length,pending,liabilities:records.length,assets,links,bank,planning:!!s.planning,budgetPresent:!!s.budget};
 return {summary,sections:s,storageEntries:[...map.entries()]};
}
export async function rehearseRecovery(json:string,owner:string,server:string){return (await prepareRecovery(json,owner,server)).summary;}
