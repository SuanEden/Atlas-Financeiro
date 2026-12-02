import {isEntitySelectable,type FinancialDataset,type FinancialEvent} from '../domain';
import {activeEventIds} from './financial-view';

/** Exact normalized description, without deleting digits or matching amount. No fuzzy guesses. */
export function classificationKey(description:string):string{
 return description.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
}
export function classificationQueue(state:FinancialDataset){
 const active=activeEventIds(state);
 const events=state.events.filter(e=>active.has(e.id)&&e.kind==='expense'&&!e.recurrenceJson);
 const eligible=new Set(state.categories.filter(c=>c.kind!=='income'&&isEntitySelectable(state.entityLifecycles??[],c.userId,'category',c.id)).map(c=>c.id));
 const evidence=new Map<string,Set<string>>();
 for(const e of events){
  if(e.status!=='confirmed'||!e.categoryId||!eligible.has(e.categoryId))continue;
  const key=classificationKey(e.description);if(!key||['despesa','pix','compra','pagamento','transferência'].includes(key))continue;
  const categories=evidence.get(key)??new Set<string>();categories.add(e.categoryId);evidence.set(key,categories);
 }
 const pending=events.filter(e=>!e.categoryId);
 const groups=new Map<string,FinancialEvent[]>();
 for(const e of pending){const key=classificationKey(e.description);const items=groups.get(key)??[];items.push(e);groups.set(key,items);}
 return [...groups.entries()].map(([key,items])=>{
  const categories=[...(evidence.get(key)??[])];
  return {key,description:items[0]!.description,items:items.sort((a,b)=>b.competenceDate.localeCompare(a.competenceDate)),totalCents:items.reduce((sum,e)=>sum+e.amountCents,0n),suggestedCategoryId:categories.length===1?categories[0]:undefined,ambiguous:categories.length>1};
 }).sort((a,b)=>b.items.length-a.items.length||a.description.localeCompare(b.description,'pt-BR'));
}
