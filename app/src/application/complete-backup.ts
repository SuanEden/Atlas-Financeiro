import {collectOrganizationBackup,organizationStorageEntries} from './organization-backup';
import {readPlanning,exportPlanning,planningScope} from '../planning/store';
import {validatePlan} from '../planning/model';
import {assertEntityId} from '../domain';
import {jsonDigest} from '../sync/protocol';
import {LiabilityStore} from './liability-store';
import {exportBankReconciliationBackup} from '../remote/bank-reconciliation';
import {readAssetPositions,validateAssetPositions} from '../domain/asset-positions';
import {readConfirmedBillPayments,validateConfirmedBillPayments} from './connected-bills';
import type {LocalFinancialState} from '../domain';
const names=['finance','liabilities','budget','localBudget','bankReconciliations','assets','billPayments'] as const;
export type BackupSection=typeof names[number]|'planning'|'organization';
type Sections=Record<typeof names[number],string|null>&{planning?:string|null;organization?:string};
export const MAX_PACKAGE_BYTES=40*1024*1024;
function scopeCheck(owner:string,scope:string){assertEntityId(owner);if(!/^[a-z0-9.-]{1,100}$/.test(scope))throw new Error('Contexto inválido.');}
export async function createBackupPackage(ownerId:string,serverId:string,sections:Sections){
 scopeCheck(ownerId,serverId);
 if(!sections.finance||!sections.liabilities||!sections.localBudget||!sections.bankReconciliations||!sections.assets||!sections.billPayments)throw new Error('Cópia incompleta.');
 if(sections.organization!==undefined&&(!sections.planning||!sections.organization))throw new Error('Cópia incompleta.');
 const payload={format:'atlas-financeiro-package',version:sections.organization!==undefined?3:sections.planning===undefined?1:2,ownerId,serverId,exportedAt:new Date().toISOString(),sections};
 const json=JSON.stringify({...payload,integritySha256:await jsonDigest(payload)},null,2);
 if(new TextEncoder().encode(json).byteLength>MAX_PACKAGE_BYTES)throw new Error('Pacote excede 40 MiB.');
 return json;
}
export async function inspectBackupPackage(json:string,owner:string,scope:string){
 scopeCheck(owner,scope);
 if(new TextEncoder().encode(json).byteLength>MAX_PACKAGE_BYTES)throw new Error('Pacote excede 40 MiB.');
 const raw=JSON.parse(json);
 if(!raw||Object.keys(raw).sort().join(',')!=='exportedAt,format,integritySha256,ownerId,sections,serverId,version'||raw.format!=='atlas-financeiro-package'||![1,2,3].includes(raw.version)||raw.ownerId!==owner||raw.serverId!==scope||!Number.isFinite(Date.parse(raw.exportedAt)))throw new Error('Formato, conta ou servidor incompatível.');
 const {integritySha256,...payload}=raw;
 if(await jsonDigest(payload)!==integritySha256)throw new Error('Integridade do pacote inválida.');
 const s=raw.sections,expected=raw.version===3?[...names,'planning','organization']:raw.version===2?[...names,'planning']:[...names];
 if(!s||Object.keys(s).sort().join(',')!==expected.sort().join(',')||expected.some(k=>!(typeof s[k]==='string'&&s[k].length>0)&&!(k==='budget'&&s[k]===null)))throw new Error('Seções inválidas.');
 for(const name of expected)if(s[name]!==null)JSON.parse(s[name]);
 if(raw.version>=2)validatePlan(JSON.parse(s.planning),owner);
 if(raw.version===3)organizationStorageEntries(JSON.parse(s.organization),scope+':'+owner);
 validateAssetPositions(JSON.parse(s.assets));validateConfirmedBillPayments(JSON.parse(s.billPayments));
 return s as Sections;
}
export async function collectBackupPackage(storage:Storage,owner:string,scope:string,finance:()=>Promise<string>,budget?:()=>Promise<string>){
 scopeCheck(owner,scope);const liabilityStore=new LiabilityStore(owner,scope);
 try{
  const financial=await finance(),liabilities=await liabilityStore.exportBackup(),cloudBudget=budget?await budget():null;
  const legacy=JSON.parse(storage.getItem('atlas:budget-draft:v1:'+encodeURIComponent(scope)+':'+owner)??'[]');
  if(!Array.isArray(legacy))throw new Error('Histórico de orçamento local inválido.');
  const bank=await exportBankReconciliationBackup(storage,owner,scope);
  const assets=readAssetPositions(storage,owner,scope),billPayments=readConfirmedBillPayments(storage,scope+':'+owner);
  const planning=exportPlanning(await readPlanning(owner,planningScope(scope)));
  const organization=JSON.stringify(collectOrganizationBackup(storage,scope+':'+owner));
  return createBackupPackage(owner,scope,{finance:financial,liabilities,budget:cloudBudget,localBudget:JSON.stringify({format:'atlas-budget-v2',localHistory:legacy},null,2),bankReconciliations:bank,assets:JSON.stringify(assets,null,2),billPayments:JSON.stringify(billPayments,null,2),planning,organization});
 }finally{liabilityStore.close();}
}
/** Restore only a compatible auxiliary snapshot, never grants bank automation or rewrites ledger entries. */
export function restorePackageModule(storage:Storage,owner:string,scope:string,section:'assets'|'billPayments',sections:Sections,state:LocalFinancialState){
 scopeCheck(owner,scope);
 const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
 if(section==='assets'){
  const rows=validateAssetPositions(JSON.parse(sections.assets!));
  if(rows.some(r=>!state.accounts.some(a=>a.id===r.accountId&&a.userId===owner&&a.kind==='investment')))throw new Error('Uma posição não possui conta de investimento correspondente.');
  const local=readAssetPositions(storage,owner,scope);
  if(local.length&&!equal(local,rows))throw new Error('A carteira local é diferente; nenhum registro foi substituído.');
  storage.setItem('atlas:asset-positions:v1:'+scope+':'+owner,JSON.stringify(rows));return rows.length-local.length;
 }
 const rows=validateConfirmedBillPayments(JSON.parse(sections.billPayments!));
 if(rows.some(r=>{const e=state.events.find(e=>e.id===r.eventId&&e.userId===owner&&e.kind==='expense'&&e.status==='confirmed'&&e.amountCents.toString()===r.amountCents&&!e.reversesEventId&&!e.recurrenceJson);return !e||state.events.some(x=>x.replacesEventId===e.id||x.reversesEventId===e.id)||!state.settlements.some(s=>s.userId===owner&&s.eventId===e.id&&s.amountCents.toString()===r.amountCents&&(s.paymentDate===r.date||s.settlementDate===r.date));}))throw new Error('Um vínculo não corresponde a um lançamento liquidado.');
 const local=readConfirmedBillPayments(storage,scope+':'+owner);
 if(local.length&&!equal(local,rows))throw new Error('Os vínculos locais são diferentes; nenhum registro foi substituído.');
 storage.setItem('atlas:card-payment-links:v1:'+scope+':'+owner,JSON.stringify(rows));return rows.length-local.length;
}
