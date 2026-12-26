import {isEntitySelectable,type FinancialDataset,type FinancialEvent} from '../domain';
import {activeEventIds} from './financial-view';
import {invoiceDescription} from '../application/keyword-rules';

import {classificationKey,isAmbiguousExpenseDescription,suggestExpenseCategory} from './category-suggestions';
export {classificationKey} from './category-suggestions';
export function classificationQueue(state:FinancialDataset){
 const active=activeEventIds(state);
 const events=state.events.filter(e=>active.has(e.id)&&e.kind==='expense'&&!e.recurrenceJson);
 const eligibleRows=state.categories.filter(c=>c.kind!=='income'&&isEntitySelectable(state.entityLifecycles??[],c.userId,'category',c.id));
 const eligible=new Set(eligibleRows.map(c=>c.id));
 const evidence=new Map<string,Set<string>>();
 for(const e of events){
  if(e.status!=='confirmed'||e.certainty!=='confirmed'||!e.categoryId)continue;
  const key=classificationKey(e.description);if(isAmbiguousExpenseDescription(e.description))continue;
  const categories=evidence.get(key)??new Set<string>();categories.add(e.categoryId);evidence.set(key,categories);
 }
 /* pagamento de fatura não é uma compra: não entra na fila de "sem categoria" */
 const pending=events.filter(e=>!e.categoryId&&!invoiceDescription(e.description));
 const groups=new Map<string,FinancialEvent[]>();
 for(const e of pending){const key=classificationKey(e.description);const items=groups.get(key)??[];items.push(e);groups.set(key,items);}
 return [...groups.entries()].map(([key,items])=>{
  const categories=[...(evidence.get(key)??[])];
  return {key,description:items[0]!.description,items:items.sort((a,b)=>b.competenceDate.localeCompare(a.competenceDate)),totalCents:items.reduce((sum,e)=>sum+e.amountCents,0n),suggestedCategoryId:categories.length===1&&eligible.has(categories[0]!)?categories[0]:categories.length===0?suggestExpenseCategory(items[0]!.description,eligibleRows.filter(c=>c.userId===items[0]!.userId))?.categoryId:undefined,ambiguous:categories.length>1};
 }).sort((a,b)=>b.items.length-a.items.length||a.description.localeCompare(b.description,'pt-BR'));
}
