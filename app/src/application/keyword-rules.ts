import {isEntitySelectable,type LocalFinancialState,type FinancialEvent,type Category} from '../domain';
import {canReclassify} from './category-overrides';
import {activeEventIds} from '../ui/financial-view';
import {confirmedBankRefunds,looksLikeBankRefund} from '../domain/bank-refunds';
import {patternKey} from './category-patterns';
export type KeywordRule={id:string;phrase:string;kind:'income'|'expense';accountId:string;categoryId:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const keywordChanged='nexo:keyword-rules-changed';
const key=(scope:string)=>'nexo:keyword-rules:v1:'+scope;
export const words=(s:string)=>patternKey(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
export function containsPhrase(description:string,phrase:string){return !!words(phrase)&&(' '+words(description)+' ').includes(' '+words(phrase)+' ');}
export function invoiceDescription(description:string){return /\b(pagamento|pagto|pgto|pagar)\b.*\bfatura\b|\bfatura\b.*\b(pagamento|pagto|pgto)\b/.test(words(description));}
export function validKeyword(s:string){const v=words(s);return v.length>=3&&v.length<=100&&/[\p{L}]/u.test(v)&&!['pix','transferencia','transferencia recebida','transferencia enviada','pagamento','compra','debito','credito','cartao','fatura','recebido','recebida','nupay','estorno','reembolso','devolucao'].includes(v)&&!invoiceDescription(v);}
export function validateRules(value:unknown):KeywordRule[]{
 if(!Array.isArray(value)||value.length>1000)throw new Error('Regras de palavras-chave inválidas.');
 const ids=new Set<string>();
 for(const r of value){if(!r||Object.keys(r).sort().join(',')!=='accountId,categoryId,id,kind,phrase'||!uuid.test(r.id)||!uuid.test(r.accountId)||!uuid.test(r.categoryId)||!['income','expense'].includes(r.kind)||typeof r.phrase!=='string'||!validKeyword(r.phrase)||words(r.phrase)!==r.phrase||ids.has(r.id))throw new Error('Regra inválida.');ids.add(r.id);}
 return value as KeywordRule[];
}
export const readKeywordRules=(storage:Pick<Storage,'getItem'>,scope:string)=>validateRules(JSON.parse(storage.getItem(key(scope))??'[]'));
export function writeKeywordRules(storage:Pick<Storage,'setItem'>,scope:string,rows:KeywordRule[]){storage.setItem(key(scope),JSON.stringify(validateRules(rows)));}
export function upsertKeywordRule(rows:KeywordRule[],rule:KeywordRule){
 const phrase=words(rule.phrase);return validateRules([...rows.filter(r=>r.id!==rule.id&&!(r.phrase===phrase&&r.kind===rule.kind&&r.accountId===rule.accountId)),{...rule,phrase}]);
}
export function keywordCandidates(state:LocalFinancialState,owner:string,rules:readonly KeywordRule[]){
 const active=activeEventIds(state),refunds=confirmedBankRefunds(state),refunded=new Set([...refunds.values()].map(e=>e.id));
 const valid=rules.filter(r=>state.accounts.some(a=>a.id===r.accountId&&a.userId===owner)&&state.categories.some(c=>c.id===r.categoryId&&c.userId===owner&&(c.kind===r.kind||c.kind==='both')&&isEntitySelectable(state.entityLifecycles??[],owner,'category',c.id)));
 const matches:{event:FinancialEvent;categoryIds:string[]}[]=[];
 const review:FinancialEvent[]=[];
 for(const e of state.events){
  if(e.userId!==owner||!active.has(e.id)||!canReclassify(e)||e.categoryId||e.status!=='confirmed'||looksLikeBankRefund(e)||refunds.has(e.id)||refunded.has(e.id)||invoiceDescription(e.description))continue;
  const categoryIds=[...new Set(valid.filter(r=>r.kind===e.kind&&r.accountId===e.accountId&&containsPhrase(e.description,r.phrase)).map(r=>r.categoryId))];
  if(categoryIds.length)matches.push({event:e,categoryIds});else review.push(e);
 }
 return {matches,review};
}

export function keywordCategoryIds(rules:readonly KeywordRule[],description:string,kind:'income'|'expense',accountId:string,categories:readonly Category[]){if(invoiceDescription(description)||/^(estorno|reembolso|devolucao|refund)\b/.test(words(description)))return [];return [...new Set(rules.filter(r=>r.kind===kind&&r.accountId===accountId&&containsPhrase(description,r.phrase)&&categories.some(c=>c.id===r.categoryId&&(c.kind===kind||c.kind==='both'))).map(r=>r.categoryId))];}
