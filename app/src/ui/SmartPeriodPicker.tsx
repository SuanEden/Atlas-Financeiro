import {useId,useRef,useState} from 'react';
import {CalendarDays,ChevronDown,Check} from 'lucide-react';
import type {DatePeriod} from '../domain';
import {formatFinancialDate} from './financial-view';
import {maskBrazilianDate,parseBrazilianDate,periodLabel,periodPresets,presetPeriod,samePeriod,validPeriod} from './smart-period';

type Props={today:string;label:string;value:DatePeriod|null;onChange:(period:DatePeriod)=>void;onAll?:()=>void};
export function SmartPeriodPicker({today,label,value,onChange,onAll}:Props){
 const id=useId(),trigger=useRef<HTMLButtonElement>(null);
 const [open,setOpen]=useState(false),[start,setStart]=useState(''),[end,setEnd]=useState(''),[error,setError]=useState('');
 function toggle(){
  if(open){setOpen(false);return;}
  const range=value??presetPeriod(today,'current');
  setStart(formatFinancialDate(range.start));setEnd(formatFinancialDate(range.end));setError('');setOpen(true);
 }
 function close(){setOpen(false);trigger.current?.focus();}
 function apply(period:DatePeriod){onChange(period);close();}
 function custom(){
  try{apply(validPeriod(parseBrazilianDate(start),parseBrazilianDate(end)));}
  catch(e){setError(e instanceof Error?e.message:'Intervalo inválido.');}
 }
 return <div className="smart-period" onKeyDown={e=>{if(e.key==='Escape'&&open){e.stopPropagation();close();}}}>
  <span className="smart-period-label" id={id+'-label'}>{label}</span>
  <button ref={trigger} className="button button--secondary smart-period-trigger" type="button" aria-label={label+': '+periodLabel(value)} aria-expanded={open} aria-controls={id+'-panel'} onClick={toggle}>
   <CalendarDays size={18} aria-hidden="true"/><span>{periodLabel(value)}</span><ChevronDown size={16} aria-hidden="true"/>
  </button>
  {open?<div className="smart-period-panel" id={id+'-panel'} role="group" aria-label="Selecionar período">
   <div className="smart-period-heading"><strong>Período da análise</strong><button type="button" className="text-button" onClick={close}>Fechar</button></div>
   <div className="smart-period-presets">{periodPresets.map(({id:kind,label:text})=>{
    const range=presetPeriod(today,kind),active=samePeriod(value,range);
    return <button className="smart-period-preset" type="button" key={kind} aria-pressed={active} onClick={()=>apply(range)}>{text}{active?<Check size={14} aria-hidden="true"/>:null}</button>;
   })}{onAll?<button className="smart-period-preset" type="button" aria-pressed={value===null} onClick={()=>{onAll();close();}}>Todos os períodos</button>:<button className="smart-period-preset" type="button" onClick={()=>document.getElementById(id+'-start')?.focus()}>Personalizado</button>}</div>
   <p className="form-note">Atalhos incluem meses completos; o intervalo personalizado inclui as duas datas.</p>
   <div className="smart-period-dates">
    <label htmlFor={id+'-start'}>Data inicial<input id={id+'-start'} type="text" inputMode="numeric" placeholder="DD/MM/AAAA" maxLength={10} value={start} onChange={e=>{setStart(maskBrazilianDate(e.target.value));setError('');}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();custom();}}}/></label>
    <label htmlFor={id+'-end'}>Data final<input id={id+'-end'} type="text" inputMode="numeric" placeholder="DD/MM/AAAA" maxLength={10} value={end} onChange={e=>{setEnd(maskBrazilianDate(e.target.value));setError('');}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();custom();}}}/></label>
   </div>
   {error?<p role="alert" className="form-error">{error}</p>:null}
   <button type="button" className="button button--primary smart-period-apply" onClick={custom}>Aplicar período</button>
  </div>:null}
 </div>;
}
