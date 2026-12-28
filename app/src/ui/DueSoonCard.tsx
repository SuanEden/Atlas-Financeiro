import {formatBRL,type LocalFinancialState} from '../domain';
import {financialAlerts} from '../domain/financial-insights';
import type {LiabilityRecord} from '../domain/liabilities';
import {parseMonthlyRecurrenceRule} from '../domain/recurrence';

const shift=(date:string,days:number)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);};
const short=(date:string)=>date.slice(8)+'/'+date.slice(5,7);

/** Contas, parcelas e faturas que vencem em até 7 dias, mais as atrasadas dos últimos 30. */
export function dueSoon(state:LocalFinancialState,records:LiabilityRecord[],today:string,days=7){
  const events=new Map(state.events.map(e=>[e.id,e]));
  return financialAlerts(state,records,today,days).items.flatMap(item=>{
    if(item.kind==='goal'||item.date<shift(today,-30))return [];
    /* recorrência sem dia informado só tem o mês: não dá para dizer que atrasou */
    const json=item.kind==='cash'?events.get(item.id.split(':')[0]!)?.recurrenceJson:undefined;
    const undated=json!==undefined&&parseMonthlyRecurrenceRule(json)?.dueDayOfMonth===undefined;
    if(undated&&item.date.slice(0,7)!==today.slice(0,7))return [];
    const when=undated?'sem dia definido':item.date<today?'atrasada desde '+short(item.date):item.date===today?'vence hoje':'vence em '+short(item.date);
    return [{id:item.id,name:item.name,date:item.date,cents:item.amountCents,when,late:!undated&&item.date<today,dated:!undated}];
  });
}
/** datas que valem aviso: os próximos 90 dias, sem atrasadas nem contas sem dia */
export const reminderDates=(state:LocalFinancialState,records:LiabilityRecord[],today:string)=>
  [...new Set(dueSoon(state,records,today,90).filter(r=>r.dated&&r.date>=today).map(r=>r.date))].sort().slice(0,120);
/* só a data e um título genérico saem do app, e apenas quando a pessoa toca no link */
export function calendarLink(date:string){
  const day=(d:string)=>d.replaceAll('-','');
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent('Conferir vencimento no NEXO Bank')+'&dates='+day(date)+'/'+day(shift(date,1));
}

export function DueSoonCard({state,records,today}:{state:LocalFinancialState;records:LiabilityRecord[];today:string}){
  const rows=dueSoon(state,records,today);
  if(!rows.length)return null;
  return <section className="due-soon" aria-label="Contas para pagar">
    <h2>Para pagar</h2>
    {rows.slice(0,5).map(r=><div className={r.late?'is-late':''} key={r.id}>
      <span>{r.name}<small>{r.when}</small></span><b>{formatBRL(r.cents)}</b>
      {r.dated&&!r.late?<a href={calendarLink(r.date)} target="_blank" rel="noopener noreferrer" aria-label={'Colocar na agenda: '+r.name}>Lembrar na agenda</a>:null}
    </div>)}
    {rows.length>5?<p>E mais {rows.length-5}.</p>:null}
  </section>;
}
