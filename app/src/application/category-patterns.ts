import type {Category} from '../domain';
export type PatternContext={kind:'income'|'expense';accountId:string};
export type CategoryPattern={description:string;categoryId:string;kind?:'income'|'expense';accountId?:string};
export const patternKey=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim().replace(/\s+/g,' ');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function eligiblePattern(description:string){
 const key=patternKey(description);
 return key.length>=4&&key.length<=500&&/[\p{L}]/u.test(key.replace(/\b(pix|para|de|da|do|pagamento|transferencia|compra|despesa|fatura|cartao|recebido|recebida|enviado|enviada)\b/g,'').replace(/[^\p{L}]/gu,''))&&!/^(estorno|reembolso|resgate|aplicacao|pagamento de fatura)\b/.test(key)&&!['pix','pagamento','transferencia','compra','despesa','fatura','cartao'].includes(key);
}
export function canRememberPattern(description:string,context?:PatternContext){
 return eligiblePattern(description)||!!context&&context.kind==='income'&&uuid.test(context.accountId)&&patternKey(description)==='transferencia recebida';
}
const keyFor=(scope:string)=>'nexo:category-patterns:v1:'+scope;
function sameScope(row:CategoryPattern,context?:PatternContext){
 return row.kind===context?.kind&&row.accountId===context?.accountId;
}
export function readPatterns(storage:Pick<Storage,'getItem'>,scope:string):CategoryPattern[]{
 const data:unknown=JSON.parse(storage.getItem(keyFor(scope))??'[]');
 if(!Array.isArray(data)||data.length>1000)throw new Error('Padrões locais inválidos.');
 for(const r of data){if(!r||typeof r.description!=='string'||r.description!==patternKey(r.description)||typeof r.categoryId!=='string'||!/^[0-9a-f-]{36}$/.test(r.categoryId))throw new Error('Padrões locais inválidos.');
 const scoped=r.kind!==undefined||r.accountId!==undefined;
 if(scoped&&(!['income','expense'].includes(r.kind)||typeof r.accountId!=='string'||!uuid.test(r.accountId)))throw new Error('Escopo de padrão inválido.');
 if(!canRememberPattern(r.description,scoped?{kind:r.kind,accountId:r.accountId}:undefined))throw new Error('Descrição de padrão inválida.');
 }
 return data as CategoryPattern[];
}
export function findPattern(rows:readonly CategoryPattern[],description:string,categories:readonly Category[],context?:PatternContext){
 const key=patternKey(description);
 const row=rows.find(r=>r.description===key&&sameScope(r,context))??(context?.kind==='income'?undefined:rows.find(r=>r.description===key&&sameScope(r)));
 const kind=context?.kind??'expense';
 return row?categories.find(c=>c.id===row.categoryId&&(c.kind===kind||c.kind==='both')):undefined;
}
export function savePattern(storage:Pick<Storage,'getItem'|'setItem'>,scope:string,description:string,categoryId:string,context?:PatternContext){
 if(!canRememberPattern(description,context)||!/^[0-9a-f-]{36}$/.test(categoryId)||context&&(!uuid.test(context.accountId)||!['income','expense'].includes(context.kind)))throw new Error('Padrão inválido.');
 const normalized=patternKey(description),rows=readPatterns(storage,scope).filter(r=>r.description!==normalized||!sameScope(r,context));
 if(rows.length>=1000)throw new Error('Limite de padrões atingido.');
 storage.setItem(keyFor(scope),JSON.stringify([...rows,{description:normalized,categoryId,...context}]));
}
export function removePattern(storage:Pick<Storage,'getItem'|'setItem'>,scope:string,description:string,context?:PatternContext){
 storage.setItem(keyFor(scope),JSON.stringify(readPatterns(storage,scope).filter(r=>r.description!==patternKey(description)||!(sameScope(r,context)||context?.kind==='expense'&&sameScope(r)))));
}
