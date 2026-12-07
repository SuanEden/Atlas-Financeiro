import {calculateCashTotals,type FinancialDataset,type DatePeriod} from '../domain';
export const normalizeSearch=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
const stop=new Set(['quanto','qual','quais','eu','meu','minha','meus','minhas','gastei','gasto','gastos','despesa','despesas','recebi','receita','receitas','recebimentos','paguei','pago','com','em','de','do','da','dos','das','no','na','nesse','neste','mes','o','a','os','as']);
/** Search realized cash by settlement date. A reversal inherits its original searchable metadata. */
export function searchRealizedCash(data:FinancialDataset,period:DatePeriod,query:string){
 const normalized=normalizeSearch(query);
 const words=normalized.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
 const expense=words.some(w=>['gastei','gasto','gastos','despesa','despesas','paguei','pago'].includes(w));
 const income=words.some(w=>['recebi','receita','receitas','recebimentos'].includes(w));
 const terms=words.filter(w=>!stop.has(w));
 const accounts=new Map(data.accounts.map(a=>[a.id,a.name])),categories=new Map(data.categories.map(c=>[c.id,c.name])),events=new Map(data.events.map(e=>[e.id,e]));
 const selected=data.events.filter(e=>{
  if(e.kind!=='income'&&e.kind!=='expense')return false;
  if(expense!==income&&e.kind!==(expense?'expense':'income'))return false;
  const original=e.reversesEventId?events.get(e.reversesEventId)??e:e;
  const text=normalizeSearch([original.description,accounts.get(original.accountId),categories.get(original.categoryId??''),!original.categoryId?'sem categoria':''].filter(Boolean).join(' '));
  return terms.every(w=>text.includes(w));
 });
 const ids=new Set(selected.map(e=>e.id));
 const rows=data.settlements.filter(s=>ids.has(s.eventId)&&s.settlementDate>=period.start&&s.settlementDate<=period.end).map(s=>({settlement:s,event:events.get(s.eventId)!})).sort((a,b)=>b.settlement.settlementDate.localeCompare(a.settlement.settlementDate)||a.settlement.id.localeCompare(b.settlement.id));
 return {totals:calculateCashTotals({...data,events:selected},period),rows,kind:expense!==income?(expense?'expense':'income'):'both'};
}
