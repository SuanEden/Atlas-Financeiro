import type {Category} from '../domain';
export type CategoryPattern={description:string;categoryId:string};
export const patternKey=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim().replace(/\s+/g,' ');
export function eligiblePattern(description:string){
 const key=patternKey(description);
 // Never remember generic transfers/payment labels or an empty description.
 return key.length>=4&&key.length<=500&&/[\p{L}]/u.test(key.replace(/\b(pix|para|de|da|do|pagamento|transferencia|compra|despesa|fatura|cartao|recebido|enviado)\b/g,'').replace(/[^\p{L}]/gu,''))&&!/^(estorno|reembolso|resgate|aplicacao)\b/.test(key)&&!['pix','pagamento','transferencia','compra','despesa','fatura','cartao'].includes(key);
}
const keyFor=(scope:string)=>'nexo:category-patterns:v1:'+scope;
export function readPatterns(storage:Pick<Storage,'getItem'>,scope:string):CategoryPattern[]{
 const data:unknown=JSON.parse(storage.getItem(keyFor(scope))??'[]');
 if(!Array.isArray(data)||data.length>1000||data.some(r=>!r||typeof r.description!=='string'||!eligiblePattern(r.description)||r.description!==patternKey(r.description)||typeof r.categoryId!=='string'||!/^[0-9a-f-]{36}$/.test(r.categoryId)))throw new Error('Padrões locais inválidos.');
 return data;
}
export function findPattern(rows:readonly CategoryPattern[],description:string,categories:readonly Category[]){
 const row=rows.find(r=>r.description===patternKey(description));
 return row?categories.find(c=>c.id===row.categoryId&&c.kind!=='income'):undefined;
}
export function savePattern(storage:Pick<Storage,'getItem'|'setItem'>,scope:string,description:string,categoryId:string){
 if(!eligiblePattern(description)||!/^[0-9a-f-]{36}$/.test(categoryId))throw new Error('Padrão inválido.');
 const normalized=patternKey(description),rows=readPatterns(storage,scope).filter(r=>r.description!==normalized);
 if(rows.length>=1000)throw new Error('Limite de padrões atingido.');
 storage.setItem(keyFor(scope),JSON.stringify([...rows,{description:normalized,categoryId}]));
}
export function removePattern(storage:Pick<Storage,'getItem'|'setItem'>,scope:string,description:string){
 storage.setItem(keyFor(scope),JSON.stringify(readPatterns(storage,scope).filter(r=>r.description!==patternKey(description))));
}
