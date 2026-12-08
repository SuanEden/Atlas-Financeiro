import type {Category} from '../domain';
export type CategoryPattern={description:string;categoryId:string};
export const patternKey=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim().replace(/\s+/g,' ');
export function eligiblePattern(description:string){
 const key=patternKey(description);
 // Never remember generic transfers/payment labels or an empty description.
 return key.length>=4&&key.length<=500&&/[\p{L}]/u.test(key.replace(/\b(pix|para|de|da|do|pagamento|transferencia|compra|despesa|fatura|cartao|recebido|enviado)\b/g,'').replace(/[^\p{L}]/gu,''))&&!/^(estorno|reembolso|resgate|aplicacao)\b/.test(key)&&!['pix','pagamento','transferencia','compra','despesa','fatura','cartao'].includes(key);
}
const keyFor=(scope:string)=>'nexo:category-patterns:v1:'+scope;
export const patternChangedEvent='nexo:category-patterns-changed';
export function validatePatterns(value:unknown):CategoryPattern[]{
 if(!Array.isArray(value)||value.length>1000)throw new Error('Padrões inválidos.');
 const seen=new Set<string>();
 for(const r of value){if(!r||typeof r!=='object'||Object.keys(r).sort().join(',')!=='categoryId,description'||typeof r.description!=='string'||!eligiblePattern(r.description)||r.description!==patternKey(r.description)||typeof r.categoryId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(r.categoryId)||seen.has(r.description))throw new Error('Padrões inválidos.');seen.add(r.description);}
 return value as CategoryPattern[];
}
export function readPatterns(storage:Pick<Storage,'getItem'>,scope:string):CategoryPattern[]{return validatePatterns(JSON.parse(storage.getItem(keyFor(scope))??'[]'));}
export function writePatterns(storage:Pick<Storage,'setItem'>,scope:string,value:unknown){storage.setItem(keyFor(scope),JSON.stringify(validatePatterns(value)));}
export async function withPatternLock(scope:string,work:()=>void){if(typeof navigator!=='undefined'&&navigator.locks)await navigator.locks.request('atlas-auxiliary:'+scope+':category_patterns',work);else work();}

export function findPattern(rows:readonly CategoryPattern[],description:string,categories:readonly Category[]){
 const row=rows.find(r=>r.description===patternKey(description));
 return row?categories.find(c=>c.id===row.categoryId&&c.kind!=='income'):undefined;
}
export function savePattern(storage:Pick<Storage,'getItem'|'setItem'>,scope:string,description:string,categoryId:string){
 if(!eligiblePattern(description)||!/^[0-9a-f-]{36}$/.test(categoryId))throw new Error('Padrão inválido.');
 const normalized=patternKey(description),rows=readPatterns(storage,scope).filter(r=>r.description!==normalized);
 if(rows.length>=1000)throw new Error('Limite de padrões atingido.');
 writePatterns(storage,scope,[...rows,{description:normalized,categoryId}]);
}
export function removePattern(storage:Pick<Storage,'getItem'|'setItem'>,scope:string,description:string){
 storage.setItem(keyFor(scope),JSON.stringify(readPatterns(storage,scope).filter(r=>r.description!==patternKey(description))));
}
