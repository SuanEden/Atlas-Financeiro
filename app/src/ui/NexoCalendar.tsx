import {useEffect,useRef,useState,type PointerEvent as ReactPointerEvent,type KeyboardEvent as ReactKeyboardEvent} from 'react';
const monthAt=(month:string,offset:number)=>{const index=Number(month.slice(0,4))*12+Number(month.slice(5,7))-1+offset;const clamped=Math.min(9999*12+11,Math.max(12,index));return String(Math.floor(clamped/12)).padStart(4,'0')+'-'+String(clamped%12+1).padStart(2,'0');};
const lastDayOfMonth=(month:string)=>{const d=new Date(month+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);d.setUTCDate(0);return d.toISOString().slice(0,10);};
type CalendarSelectionMode = 'range' | 'days' | 'single';
export function NexoCalendar({mode, start, end, days, focusMonth, onRange, onDays, onClear, compact=false, today,min,max,allowClear=true}:{
  mode:CalendarSelectionMode; start:string; end:string; days:string[]; focusMonth:string; compact?:boolean; today?:string; min?:string|undefined; max?:string|undefined; allowClear?:boolean;
  onRange:(start:string,end:string)=>void; onDays:(days:string[])=>void; onClear:()=>void;
}){
  const [shownMonth,setShownMonth] = useState(focusMonth);
  const root=useRef<HTMLDivElement>(null);
  const focusTarget=useRef<string|null>(null);
  useEffect(()=>{if(focusTarget.current){root.current?.querySelector<HTMLButtonElement>('[data-chart-date="'+focusTarget.current+'"]')?.focus();focusTarget.current=null;}},[shownMonth]);
  const anchor = useRef<string|null>(null);
  const pointerOrigin = useRef<string|null>(null);
  const dragged = useRef(false);
  const selected = new Set(days);
  const parts = new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'America/Fortaleza'}).formatToParts(new Date());
  const part=(type:string)=>parts.find(p=>p.type===type)?.value??'';
  const todayDate=today??(part('year')+'-'+part('month')+'-'+part('day'));
  const todayMonth=todayDate.slice(0,7);
  const unavailable=(date:string)=>Boolean((min&&date<min)||(max&&date>max));
  const selectionDescription = mode==='single'?(start?'Data: '+start.split('-').reverse().join('/'):'Escolha uma data'):mode==='range'
    ? start&&end ? 'De '+start.split('-').reverse().join('/')+' até '+end.split('-').reverse().join('/') : 'Selecione o primeiro dia'
    : days.length+' '+(days.length===1?'dia selecionado':'dias selecionados');
  function moveFocus(event:ReactKeyboardEvent<HTMLButtonElement>,date:string){
    const d=new Date(date+'T12:00:00Z');
    if(event.key==='ArrowLeft')d.setUTCDate(d.getUTCDate()-1);
    else if(event.key==='ArrowRight')d.setUTCDate(d.getUTCDate()+1);
    else if(event.key==='ArrowUp')d.setUTCDate(d.getUTCDate()-7);
    else if(event.key==='ArrowDown')d.setUTCDate(d.getUTCDate()+7);
    else if(event.key==='Home')d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
    else if(event.key==='End')d.setUTCDate(d.getUTCDate()+6-(d.getUTCDay()+6)%7);
    else if(event.key==='PageUp'||event.key==='PageDown'){const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+(event.key==='PageUp'?-1:1)*(event.shiftKey?12:1));if(d.getUTCFullYear()<1||d.getUTCFullYear()>9999)return;d.setUTCDate(Math.min(day,Number(lastDayOfMonth(d.toISOString().slice(0,7)).slice(8))));}
    else return;
    event.preventDefault();event.stopPropagation();
    if(d.getUTCFullYear()<1||d.getUTCFullYear()>9999)return;
    const next=d.toISOString().slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(next)||next<'0001-01-01'||unavailable(next))return;
    const btn=root.current?.querySelector<HTMLButtonElement>('[data-chart-date="'+next+'"]');
    if(btn){btn.focus();return;}
    focusTarget.current=next;setShownMonth(next.slice(0,7));
  }
  const renderMonth=(month:string)=>{
    const first = new Date(month+'-01T12:00:00Z').getUTCDay();
    const offset = (first+6)%7;
    const total=Number(lastDayOfMonth(month).slice(8));
    return <div className="chart-calendar-month" key={month}>
      <strong>{new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T12:00:00Z'))}</strong>
      <div className="chart-calendar-days">{['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map((label,i)=><span key={'weekday-'+i} className="chart-calendar-weekday">{label}</span>)}
        {Array.from({length:offset},(_,i)=><span key={'padding-'+i} aria-hidden="true" />)}
        {Array.from({length:total},(_,i)=>{
          const date=month+'-'+String(i+1).padStart(2,'0');
          const marked=mode==='single'?date===start:mode==='days'?selected.has(date):Boolean(start && end && date>=start && date<=end);
          return <button type="button" key={date} data-chart-date={date} disabled={unavailable(date)}
            onKeyDown={event=>moveFocus(event,date)} aria-label={date} aria-current={date===todayDate?'date':undefined} aria-pressed={marked} className={'chart-calendar-day'+(marked?' is-selected':'')+((mode==='range' && (date===start||date===end))||(mode==='single'&&marked)?' is-endpoint':'')}
            onPointerDown={mode==='range' ? (event)=>{
              if(event.button!==0)return;
              event.preventDefault();
              if(anchor.current){const a=anchor.current;onRange(a<date?a:date,a<date?date:a);anchor.current=null;pointerOrigin.current=null;return;}
              anchor.current=date;pointerOrigin.current=date;dragged.current=false;onRange(date,date);
              try { event.currentTarget.closest<HTMLElement>('.chart-calendar')?.setPointerCapture(event.pointerId); } catch { /* Click selection remains available if capture fails. */ }
            }:undefined}
            onPointerEnter={mode==='range' ? (event)=>{
              if(!pointerOrigin.current || (event.buttons&1)===0)return;
              const a=pointerOrigin.current;
              if(date!==a)dragged.current=true;
              onRange(a<date?a:date,a<date?date:a);
            }:undefined}
            onClick={(event)=>{
              if(mode==='single'){onRange(date,date);return;}
              if(mode==='days'){onDays(selected.has(date)?days.filter(d=>d!==date):[...days,date].sort());return;}
              if(event.detail!==0)return;
              if(anchor.current){const a=anchor.current;onRange(a<date?a:date,a<date?date:a);anchor.current=null;}
              else {anchor.current=date;onRange(date,date);}
            }}
          >{i+1}</button>;
        })}
      </div>
    </div>;
  };
  const dayAtPointer=(event:ReactPointerEvent<HTMLDivElement>)=>{
    const target=event.currentTarget.ownerDocument.elementFromPoint(event.clientX,event.clientY);
    return target instanceof Element ? target.closest<HTMLButtonElement>('[data-chart-date]')?.dataset.chartDate : undefined;
  };
  return <div ref={root} className="chart-calendar" onPointerMove={(event)=>{
    if(mode!=='range'||!pointerOrigin.current)return;
    if((event.buttons&1)===0 && event.pointerType==='mouse')return;
    const date=dayAtPointer(event);
    if(!date)return;
    const a=pointerOrigin.current;
    if(date!==a)dragged.current=true;
    onRange(a<date?a:date,a<date?date:a);
  }} onPointerUp={(event)=>{
    if(mode!=='range'||!pointerOrigin.current)return;
    const date=dayAtPointer(event);
    if(date){const a=pointerOrigin.current;onRange(a<date?a:date,a<date?date:a);}
    if(dragged.current)anchor.current=null;
    pointerOrigin.current=null;dragged.current=false;
    try { if(event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* Capture may already have ended. */ }
  }} onPointerCancel={()=>{pointerOrigin.current=null;dragged.current=false;}}>
    <div className="chart-calendar-toolbar">
      <div className="chart-calendar-toolbar-title"><strong>{mode==='single'?'Escolha uma data':mode==='range'?'Escolha um intervalo':'Escolha dias específicos'}</strong><span>{mode==='single'?'Selecione um dia ou use o campo de data.':mode==='range'?'Arraste entre duas datas ou clique no início e no fim.':'Clique nos dias para marcar ou desmarcar.'}</span></div>
      <div className="chart-calendar-nav">
        <button type="button" className="chart-calendar-today" onClick={()=>setShownMonth(todayMonth)}>Hoje</button>
        <button type="button" aria-label="Meses anteriores" disabled={shownMonth==='0001-01'} onClick={()=>setShownMonth(m=>monthAt(m,-1))}>‹</button>
        <button type="button" aria-label="Próximos meses" disabled={shownMonth==='9999-12'} onClick={()=>setShownMonth(m=>monthAt(m,1))}>›</button>
      </div>
    </div>
    <div className={"chart-calendar-months"+(compact?" chart-calendar-months--single":"")}>{renderMonth(shownMonth)}{compact||shownMonth==='9999-12'?null:renderMonth(monthAt(shownMonth,1))}</div>
    <div className="chart-calendar-footer" aria-live="polite"><span>{selectionDescription}</span>{allowClear?<button type="button" onClick={()=>{anchor.current=null;pointerOrigin.current=null;onClear();}}>Limpar seleção</button>:null}</div>
  </div>;
}

