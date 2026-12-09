import {currentLifecycle,type FinancialDataset} from '../domain';
export type RemovedAccount={id:string;archiveVersion:number};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const accountListChanged='nexo:removed-accounts-changed';
const key=(scope:string)=>'nexo:removed-accounts:v1:'+scope;
export function validateRemovedAccounts(value:unknown):RemovedAccount[]{
 if(!Array.isArray(value)||value.length>10000)throw new Error('Lista de exclusões inválida.');
 const ids=new Set<string>();
 for(const row of value){if(!row||typeof row!=='object'||Object.keys(row).sort().join(',')!=='archiveVersion,id'||typeof row.id!=='string'||!uuid.test(row.id)||!Number.isSafeInteger(row.archiveVersion)||row.archiveVersion<1||ids.has(row.id))throw new Error('Lista de exclusões inválida.');ids.add(row.id);}
 return value as RemovedAccount[];
}
export function readRemovedAccounts(storage:Pick<Storage,'getItem'>,scope:string){return validateRemovedAccounts(JSON.parse(storage.getItem(key(scope))??'[]'));}
export function writeRemovedAccounts(storage:Pick<Storage,'setItem'>,scope:string,rows:RemovedAccount[]){storage.setItem(key(scope),JSON.stringify(validateRemovedAccounts(rows)));}
export function isRemovedAccount(state:FinancialDataset,owner:string,id:string,rows:readonly RemovedAccount[]){
 const life=currentLifecycle(state.entityLifecycles??[],owner,'account',id);
 return life.state==='archived'&&rows.some(r=>r.id===id&&r.archiveVersion===life.version);
}
export function removeArchivedAccounts(state:FinancialDataset,owner:string,ids:readonly string[],prior:readonly RemovedAccount[]):RemovedAccount[]{
 if(!ids.length||ids.length>10000||new Set(ids).size!==ids.length)throw new Error('Seleção inválida.');
 const next=new Map(prior.map(r=>[r.id,r]));
 for(const id of ids){
  const account=state.accounts.find(a=>a.id===id&&a.userId===owner);
  const life=currentLifecycle(state.entityLifecycles??[],owner,'account',id);
  if(!account||life.state!=='archived'||life.version<1)throw new Error('Uma conta não está mais arquivada. Atualize a lista antes de excluir.');
  next.set(id,{id,archiveVersion:life.version});
 }
 return validateRemovedAccounts([...next.values()]);
}
