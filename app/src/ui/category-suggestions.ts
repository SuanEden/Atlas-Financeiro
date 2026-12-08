import type {Category,FinancialEvent} from '../domain';
import {normalizeCategoryName} from '../application/category-library';
const rules=[
 {pattern:/^uber(?:\s|\*|$)/,groups:['Transporte'],names:['Uber','Aplicativos','Transporte por aplicativo','Aplicativo']},
 {pattern:/^spotify(?:\s|\*|$)/,groups:['Comunicação e tecnologia','Serviços e assinaturas'],names:['Spotify','Assinaturas']},
 {pattern:/^chatgpt(?:\s|\*|$)/,groups:['Comunicação e tecnologia','Serviços e assinaturas'],names:['ChatGPT','Assinaturas']},
 {pattern:/^(supermercado|hipermercado)(?:\s|\*|$)/,groups:['Alimentação'],names:['Mercado','Supermercado e mercado']},
 {pattern:/^(padaria|panificadora)(?:\s|\*|$)/,groups:['Alimentação'],names:['Padaria']},
 {pattern:/^(farmacia|drogaria)(?:\s|\*|$)/,groups:['Saúde'],names:['Medicamentos','Farmácia']},
];
type CategoryHistoryRow=Pick<FinancialEvent,'description'|'categoryId'|'kind'|'status'|'certainty'|'recurrenceJson'>;
const ambiguous=/\b(pix|fatura|estorno|transferencia|aplicacao|resgate|pagamento|reembolso)\b/;
export function classificationKey(description:string):string{
 return description.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
}
export function isAmbiguousExpenseDescription(description:string):boolean{
 const key=normalizeCategoryName(description);
 return !key||key.length>500||['despesa','compra'].includes(key)||ambiguous.test(key);
}
/** Learn only from active, confirmed expenses supplied by the caller.
 * Exact normalized description and unanimous category; never auto-apply. */
export function suggestHistoricalExpenseCategory(description:string,categories:readonly Category[],history:readonly CategoryHistoryRow[]){
 const normalized=classificationKey(description);
 if(isAmbiguousExpenseDescription(description))return {matched:false};
 const matches=history.filter(e=>e.kind==='expense'&&e.status==='confirmed'&&e.certainty==='confirmed'&&!e.recurrenceJson&&e.categoryId&&classificationKey(e.description??'')===normalized);
 if(matches.length===0)return {matched:false};
 const ids=new Set(matches.map(e=>e.categoryId));
 const category=ids.size===1?categories.find(c=>c.id===matches[0]!.categoryId&&c.kind!=='income'):undefined;
 if(!category)return {matched:true};
 const parent=category.parentId?categories.find(c=>c.id===category.parentId):undefined;
 if(category.parentId&&!parent)return {matched:true};
 return {matched:true,suggestion:{categoryId:category.id,label:parent?parent.name+' > '+category.name:category.name}};
}
/** Explicit suggestions only; never creates categories or changes a ledger entry. */
export function suggestExpenseCategory(description:string,categories:readonly Category[],history:readonly CategoryHistoryRow[]=[]){
 const learned=suggestHistoricalExpenseCategory(description,categories,history);
 if(learned.matched)return learned.suggestion;
 const normalized=normalizeCategoryName(description);
 if(isAmbiguousExpenseDescription(description))return;
 const rule=rules.find(r=>r.pattern.test(normalized));if(!rule)return;
 const eligible=categories.filter(c=>c.kind!=='income');
 const parents=eligible.filter(c=>!c.parentId&&rule.groups.some(group=>normalizeCategoryName(c.name)===normalizeCategoryName(group)));
 if(parents.length!==1)return;
 for(const name of rule.names){
  const rows=eligible.filter(c=>c.parentId===parents[0]!.id&&normalizeCategoryName(c.name)===normalizeCategoryName(name));
  if(rows.length>1)return;
  if(rows.length===1)return {categoryId:rows[0]!.id,label:parents[0]!.name+' > '+rows[0]!.name};
 }
}
