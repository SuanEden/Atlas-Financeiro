/* Relatório do mês (etapa 2 de docs/PLANO_CELULAR_E_GESTAO.md). Mesma regra de caixa dos totais do
   painel: liquidações efetivas, com estornos subtraindo. */
import {calculateCashTotals,type LocalFinancialState} from '../domain';

const lastDay=(month:string)=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).getUTCDate();
export function previousMonth(month:string){const d=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7))-2,1));return d.toISOString().slice(0,7);}

function spendingByCategory(state:LocalFinancialState,start:string,end:string){
  const events=new Map(state.events.map(e=>[e.id,e])),categories=new Map(state.categories.map(c=>[c.id,c]));
  const root=(id:string|undefined)=>{let current=id?categories.get(id):undefined;const seen=new Set<string>();
    while(current?.parentId&&!seen.has(current.id)&&categories.has(current.parentId)){seen.add(current.id);current=categories.get(current.parentId);}
    return current?.id??'';};
  const totals=new Map<string,bigint>();
  for(const s of state.settlements){
    if(s.settlementDate<start||s.settlementDate>end)continue;
    const e=events.get(s.eventId);if(e?.kind!=='expense')continue;
    const key=root(e.categoryId);totals.set(key,(totals.get(key)??0n)+s.amountCents*(e.reversesEventId?-1n:1n));
  }
  return totals;
}

export function monthReport(state:LocalFinancialState,month:string,today:string){
  const current=today.slice(0,7),partial=month===current;
  const day=partial?Number(today.slice(8)):lastDay(month),before=previousMonth(month);
  /* mês em andamento compara os mesmos dias; mês encerrado compara mês inteiro */
  const beforeDay=partial?Math.min(day,lastDay(before)):lastDay(before);
  const range=(m:string,d:number)=>({start:m+'-01',end:m+'-'+String(d).padStart(2,'0')});
  const now=range(month,day),then=range(before,beforeDay);
  const nowSpent=spendingByCategory(state,now.start,now.end),thenSpent=spendingByCategory(state,then.start,then.end);
  const names=new Map(state.categories.map(c=>[c.id,c.name]));
  const rows=[...new Set([...nowSpent.keys(),...thenSpent.keys()])]
    .map(id=>({id,name:id?names.get(id)??'Categoria removida':'Sem categoria',now:nowSpent.get(id)??0n,before:thenSpent.get(id)??0n}))
    .filter(r=>r.now!==0n||r.before!==0n)
    .sort((a,b)=>a.now<b.now?1:a.now>b.now?-1:a.before<b.before?1:a.before>b.before?-1:0);
  const rise=rows.filter(r=>r.now>r.before).sort((a,b)=>(a.now-a.before)<(b.now-b.before)?1:-1)[0];
  const fall=rows.filter(r=>r.now<r.before).sort((a,b)=>(a.before-a.now)<(b.before-b.now)?1:-1)[0];
  return {month,before,partial,day,beforeDay,cash:calculateCashTotals(state,now),previous:calculateCashTotals(state,then),rows,rise,fall};
}
