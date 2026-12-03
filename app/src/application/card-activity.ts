import {assertIsoDate} from '../domain';
type Row={id:string;description:string;date:string;amountCents:bigint;category:string|null;status:string|null;installment:string|null};
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const label=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim().slice(0,500):null;
/** Read-only card activity. Never posts transactions or assumes a bill is paid. */
export function cardActivity(payload:unknown,accountId:string):{rows:Row[];partial:boolean}{
 const body=obj(payload);if(!Array.isArray(body.results))throw new Error('Resposta bancária inválida.');
 const rows=new Map<string,Row>();let partial=Boolean(body.next)||Boolean(body.nextCursor)||(typeof body.totalPages==='number'&&body.totalPages>1);
 for(const value of body.results){const r=obj(value);const id=label(r.id),description=label(r.description),day=typeof r.date==='string'?r.date.slice(0,10):'';const amount=r.amount;
 if(!id||!description||r.accountId!==accountId||r.currencyCode!=='BRL'||typeof amount!=='number'||!Number.isFinite(amount)||Math.abs(amount)>999999999.99){partial=true;continue;}
 try{assertIsoDate(day);}catch{partial=true;continue;}
 const scaled=Math.round(amount*100);if(!Number.isSafeInteger(scaled)||Math.abs(amount*100-scaled)>0.0001){partial=true;continue;}
 const meta=obj(r.creditCardMetadata),n=meta.installmentNumber,total=meta.totalInstallments;
 const installment=typeof n==='number'&&typeof total==='number'&&Number.isInteger(n)&&Number.isInteger(total)&&n>=1&&total>=n&&total<=120?'Parcela '+n+'/'+total:null;
 if(rows.has(id)){partial=true;continue;}
 rows.set(id,{id,description,date:day,amountCents:BigInt(scaled),category:label(r.category),status:label(r.status),installment});
 }
 return {rows:[...rows.values()].sort((a,b)=>b.date.localeCompare(a.date)),partial};
}
