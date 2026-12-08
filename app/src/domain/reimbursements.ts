import type {Category} from './models';

/** Explicit category hierarchy only: never infer reimbursements from descriptions or amounts. */
export function isReimbursementCategory(categories:readonly Category[],categoryId:string|undefined,userId:string):boolean {
 const byId=new Map(categories.filter(c=>c.userId===userId).map(c=>[c.id,c]));
 const visited=new Set<string>();
 let id=categoryId;
 while(id!==undefined){
  if(visited.has(id))return false;
  visited.add(id);
  const category=byId.get(id);
  if(!category||category.kind==='expense')return false;
  if(!category.parentId)return category.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('pt-BR')==='reembolsos';
  id=category.parentId;
 }
 return false;
}
