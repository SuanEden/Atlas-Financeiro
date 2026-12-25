/* Cobranças que se repetem: mesma descrição, uma por mês, valor parecido, em 3 dos últimos 4 meses.
   Só informa; não cria recorrência nem altera lançamentos. */
import type {FinancialEvent,LocalFinancialState} from '../domain';
import {invoiceDescription,words} from '../application/keyword-rules';
import {activeEventIds} from './financial-view';
import {previousMonth} from './month-report';

export type Subscription={key:string;name:string;cents:bigint;day:number};
/* números de parcela, data e código mudam a cada mês */
const identity=(description:string)=>words(description).replace(/\b\w*\d\w*\b/g,' ').replace(/\s+/g,' ').trim();

export function subscriptions(state:LocalFinancialState,owner:string,today:string):Subscription[]{
  const current=today.slice(0,7),months=[current];
  while(months.length<4)months.push(previousMonth(months[months.length-1]!));
  const active=activeEventIds(state);
  const groups=new Map<string,FinancialEvent[]>();
  for(const e of state.events){
    if(e.userId!==owner||e.kind!=='expense'||e.status!=='confirmed'||!active.has(e.id)||e.recurrenceJson||e.competenceDate>today||!months.includes(e.competenceDate.slice(0,7))||invoiceDescription(e.description))continue;
    const key=identity(e.description);
    if(key.length<3||/\b(pix|ted|doc|transferencia|saque|parcela)\b/.test(key))continue;
    groups.set(key,[...groups.get(key)??[],e]);
  }
  const result:Subscription[]=[];
  for(const [key,events] of groups){
    const seen=new Set(events.map(e=>e.competenceDate.slice(0,7)));
    /* uma por mês, ainda cobrando (este mês ou o anterior) */
    if(seen.size<3||seen.size!==events.length||(!seen.has(current)&&!seen.has(months[1]!)))continue;
    const last=[...events].sort((a,b)=>b.competenceDate.localeCompare(a.competenceDate))[0]!;
    if(events.some(e=>{const d=e.amountCents>last.amountCents?e.amountCents-last.amountCents:last.amountCents-e.amountCents;return d*100n>last.amountCents*15n;}))continue;
    const days=events.map(e=>Number(e.competenceDate.slice(8)));
    if(Math.max(...days)-Math.min(...days)>6)continue;
    result.push({key,name:last.description,cents:last.amountCents,day:Number(last.competenceDate.slice(8))});
  }
  return result.sort((a,b)=>a.cents<b.cents?1:a.cents>b.cents?-1:a.name.localeCompare(b.name));
}
