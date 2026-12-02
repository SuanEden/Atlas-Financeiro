export interface BudgetRevision {id:string;categoryId:string;month:string;limitCents:string|null;recordedAt:string}
export interface BudgetChange {id:string;categoryId:string;month:string;limitCents:string|null;previousId:string|null}
export interface BudgetPort {read():Promise<BudgetRevision[]>;append(change:BudgetChange):Promise<BudgetRevision[]>}
export function validateBudgetHistory(value:unknown):BudgetRevision[]{
 if(!Array.isArray(value))throw new Error('Histórico remoto inválido.');
 const ids=new Set<string>();
 return value.map((r:unknown)=>{
  if(!r||typeof r!=='object')throw new Error('Revisão inválida.');
  const v=r as Record<string,unknown>;
  if(typeof v.id!=='string'||ids.has(v.id)||typeof v.categoryId!=='string'||typeof v.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.month)||typeof v.recordedAt!=='string'||!Number.isFinite(Date.parse(v.recordedAt))||!(v.limitCents===null||(typeof v.limitCents==='string'&&/^[1-9]\d{0,10}$/.test(v.limitCents))))throw new Error('Revisão remota inválida.');
  ids.add(v.id);
  return {id:v.id,categoryId:v.categoryId,month:v.month,limitCents:v.limitCents,recordedAt:v.recordedAt} as BudgetRevision;
 });
}
