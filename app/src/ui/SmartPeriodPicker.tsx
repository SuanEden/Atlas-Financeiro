import {useEffect,useId,useLayoutEffect,useRef,useState,type CSSProperties} from 'react';
import {CalendarDays,ChevronDown,Check,X} from 'lucide-react';
import type {DatePeriod} from '../domain';
import {formatFinancialDate} from './financial-view';
import {NexoCalendar} from './NexoCalendar';
import {maskBrazilianDate,parseBrazilianDate,periodLabel,periodPresets,presetPeriod,samePeriod,validPeriod} from './smart-period';

type Props={today:string;label:string;value:DatePeriod|null;onChange:(period:DatePeriod)=>void;onAll?:()=>void};
export function SmartPeriodPicker({today,label,value,onChange,onAll}:Props){
 const id=useId(),trigger=useRef<HTMLButtonElement>(null),root=useRef<HTMLDivElement>(null),panel=useRef<HTMLDivElement>(null);
 const [open,setOpen]=useState(false),[editing,setEditing]=useState(false),[start,setStart]=useState(''),[end,setEnd]=useState(''),[error,setError]=useState('');
 const [position,setPosition]=useState<CSSProperties>({visibility:'hidden'});
 function toggle(){
  if(open){close();return;}
  const range=value??presetPeriod(today,'current');
  setStart(formatFinancialDate(range.start));setEnd(formatFinancialDate(range.end));setError('');
  setEditing(Boolean(value&&!periodPresets.some(p=>samePeriod(value,presetPeriod(today,p.id)))));
  setPosition({visibility:'hidden'});setOpen(true);
 }
 function close(restore=true){setOpen(false);if(restore)trigger.current?.focus({preventScroll:true});}
 function apply(period:DatePeriod){onChange(period);close();}
 function calendarDate(value:string){try{return parseBrazilianDate(value);}catch{return '';}}
 function custom(){
  try{apply(validPeriod(parseBrazilianDate(start),parseBrazilianDate(end)));}
  catch(e){setError(e instanceof Error?e.message:'Intervalo inválido.');}
 }
 useLayoutEffect(()=>{
  if(!open||!panel.current)return;
  const el=panel.current;
  if(typeof el.showPopover==='function'){try{el.showPopover();}catch{el.removeAttribute('popover');}}
  else el.removeAttribute('popover');
  function place(){
   const r=trigger.current?.getBoundingClientRect();if(!r)return;
   const vv=window.visualViewport,x=vv?.offsetLeft??0,y=vv?.offsetTop??0,w=vv?.width??innerWidth,h=vv?.height??innerHeight;
   const width=Math.min(Math.max(r.width,340),w-16),below=y+h-r.bottom-14,above=r.top-y-14;
   const preferAbove=below<Math.min(editing?460:300,h*.6)&&above>below;
   const room=preferAbove?above:below,center=room<Math.min(editing?320:200,h*.65);
   const maxHeight=Math.min(560,center?h-16:room);
   setPosition({visibility:'visible',width,maxHeight,left:Math.max(x+8,Math.min(r.left,x+w-width-8)),
    ...(center?{top:y+8}:preferAbove?{bottom:innerHeight-r.top+6}:{top:r.bottom+6})});
  }
  place();window.addEventListener('resize',place);window.addEventListener('scroll',place,true);
  window.visualViewport?.addEventListener('resize',place);window.visualViewport?.addEventListener('scroll',place);
  return()=>{window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true);window.visualViewport?.removeEventListener('resize',place);window.visualViewport?.removeEventListener('scroll',place);if(typeof el.hidePopover==='function'&&el.matches(':popover-open'))el.hidePopover();};
 },[open,editing]);
 useEffect(()=>{
  if(!open)return;
  const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!root.current?.contains(e.target))setOpen(false);};
  document.addEventListener('pointerdown',outside,true);
  return()=>document.removeEventListener('pointerdown',outside,true);
 },[open]);
 return <div ref={root} className="smart-period" onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();close();}}}>
  <span className="smart-period-label" id={id+'-label'}>{label}</span>
  <button ref={trigger} className="button button--secondary smart-period-trigger" type="button" aria-label={label+': '+periodLabel(value)} aria-expanded={open} aria-controls={open?id+'-panel':undefined} onClick={toggle}>
   <CalendarDays size={18} aria-hidden="true"/><span>{periodLabel(value)}</span><ChevronDown size={16} aria-hidden="true"/>
  </button>
  {open?<div ref={panel} popover="manual" style={position} className="smart-period-panel smart-period-premium" id={id+'-panel'} role="group" aria-label="Selecionar período">
   <div className="smart-period-heading"><strong>Selecionar período</strong><button type="button" className="smart-period-close" aria-label="Fechar" onClick={()=>close()}><X size={18}/></button></div>
   <div className="smart-period-presets">{periodPresets.map(({id:kind,label:text})=>{
    const range=presetPeriod(today,kind),active=!editing&&samePeriod(value,range);
    return <button className="smart-period-preset" type="button" key={kind} aria-pressed={active} onClick={()=>apply(range)}>{text}{active?<Check size={16} aria-hidden="true"/>:null}</button>;
   })}{onAll?<button className="smart-period-preset" type="button" aria-pressed={!editing&&value===null} onClick={()=>{onAll();close();}}>Todos os períodos{!editing&&value===null?<Check size={16} aria-hidden="true"/>:null}</button>:null}
   <button className="smart-period-preset smart-period-custom" type="button" aria-pressed={editing} onClick={()=>{setEditing(v=>!v);setError('');}}><CalendarDays size={17} aria-hidden="true"/>Personalizado{editing?<Check size={16} aria-hidden="true"/>:null}</button></div>
   {editing?<div className="smart-period-custom-fields">
   <div className="smart-period-dates">
    <label htmlFor={id+'-start'}>Data inicial<input id={id+'-start'} type="text" inputMode="numeric" placeholder="DD/MM/AAAA" maxLength={10} value={start} onChange={e=>{setStart(maskBrazilianDate(e.target.value));setError('');}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();custom();}}}/></label>
    <label htmlFor={id+'-end'}>Data final<input id={id+'-end'} type="text" inputMode="numeric" placeholder="DD/MM/AAAA" maxLength={10} value={end} onChange={e=>{setEnd(maskBrazilianDate(e.target.value));setError('');}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();custom();}}}/></label>
   </div>
   <div className="smart-period-calendar"><NexoCalendar compact today={today} mode="range" start={calendarDate(start)} end={calendarDate(end)} days={[]} focusMonth={(calendarDate(start)||today).slice(0,7)} onRange={(a,b)=>{setStart(formatFinancialDate(a));setEnd(formatFinancialDate(b));setError('');}} onDays={()=>{}} onClear={()=>{setStart('');setEnd('');setError('');}}/></div>
   {error?<p role="alert" className="form-error">{error}</p>:null}
   <button type="button" className="button button--primary smart-period-apply" onClick={custom}>Aplicar período</button>
   </div>:<p className="smart-period-hint">Atalhos incluem meses completos.</p>}
  </div>:null}
 </div>;
}
