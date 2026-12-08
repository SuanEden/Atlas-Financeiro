import {calculateAccountBalance,getAccountReconciliation,assertIsoDate,type FinancialDataset} from '../domain';
import type {NetWorthSnapshot} from './model';
export function netWorthBase(data:FinancialDataset,today:string){
 assertIsoDate(today);
 const accounts=data.accounts.filter(a=>a.kind!=='transport'&&!(a.kind==='other'&&a.name.trim().toLocaleLowerCase('pt-BR')==='recebimentos a conciliar'));
 const reconciled=accounts.filter(a=>{const r=getAccountReconciliation(data,a.id);return r?.certainty==='confirmed'&&r.referenceDate<=today;});
 return {count:accounts.length,reconciled:reconciled.length,balanceCents:accounts.length>0&&reconciled.length===accounts.length?accounts.reduce((n,a)=>n+calculateAccountBalance(data,a.id,today),0n):null};
}
export function netWorthValue(row:NetWorthSnapshot){return BigInt(row.accountBalanceCents)+BigInt(row.externalAssetsCents)-BigInt(row.externalLiabilitiesCents);}
