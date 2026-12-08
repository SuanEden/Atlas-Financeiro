import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {CalendarDays} from 'lucide-react';
import {NexoCalendar} from './NexoCalendar';
type Props={label:ReactNode;value:string;onChange:(value:string)=>void;min?:string;max?:string;required?:boolean;ariaLabel?:string;disabled?:boolean};
export function NexoDateField({label,value,onChange,min,max,required,ariaLabel,disabled}:Props){
 const id=useId(),trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null),[open,setOpen]=useState(false);
 const parts=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'America/Fortaleza'}).formatToParts(new Date());
 const part=(type:string)=>parts.find(p=>p.type===type)?.value??'';
 const today=part('year')+'-'+part('month')+'-'+part('day');
 const candidate=/^\d{4}-\d{2}-\d{2}$/.test(value)&&value>='0001-01-01'&&Number.isFinite(Date.parse(value+'T12:00:00Z'))?value:today;
 const initial=min&&candidate<min?min:max&&candidate>max?max:candidate;
 function close(){setOpen(false);trigger.current?.focus();}
 useEffect(()=>{if(open){const root=panel.current;const selected=root?.querySelector<HTMLButtonElement>('[data-chart-date][aria-pressed="true"]:not(:disabled)')??root?.querySelector<HTMLButtonElement>('[data-chart-date][aria-current="date"]:not(:disabled)')??root?.querySelector<HTMLButtonElement>('[data-chart-date]:not(:disabled)');selected?.focus();}},[open]);
 return <div className="nexo-date-field" onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();close();}}}>
  <label htmlFor={id}>{label}<input id={id} type="date" aria-label={ariaLabel} value={value} min={min} max={max} required={required} disabled={disabled} onChange={e=>onChange(e.target.value)}/></label>
  <button ref={trigger} type="button" className="icon-button nexo-date-trigger" aria-label="Abrir calendário" title="Abrir calendário" aria-expanded={open} aria-controls={id+'-calendar'} disabled={disabled} onClick={()=>open?close():setOpen(true)}><CalendarDays size={18} aria-hidden="true"/></button>
  {open?<div ref={panel} className="nexo-date-popover" id={id+'-calendar'} role="group" aria-label="Calendário de data">
    <NexoCalendar compact mode="single" start={value} end={value} today={today} focusMonth={initial.slice(0,7)} days={[]} min={min} max={max} allowClear={!required} onRange={date=>{onChange(date);close();}} onDays={()=>{}} onClear={()=>{onChange('');close();}}/>
    <button type="button" className="text-button" onClick={close}>Fechar calendário</button>
  </div>:null}
 </div>;
}
