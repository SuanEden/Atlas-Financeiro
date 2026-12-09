import {NexoSelect} from './NexoSelect';
const names=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
export function NexoMonthField({label,value,onChange}:{label:string;value:string;onChange:(value:string)=>void}){
 const now=new Date().getFullYear();const safe=/^\\d{4}-(0[1-9]|1[0-2])$/.test(value)?value:'';const [year,month]=safe.split('-');const y=safe?Number(year):now;
 const years=Array.from({length:Math.max(now+10,y)-Math.min(now-10,y)+1},(_,i)=>Math.min(now-10,y)+i);
 return <div className="nexo-month-field" role="group" aria-label={label}><span>{label}</span><div className="nexo-month-fields"><NexoSelect aria-label={label+' — mês'} value={month??''} onChange={e=>onChange((year||String(now))+'-'+e.target.value)}>{!safe?<option value="">Selecione mês</option>:null}{names.map((name,i)=><option key={name} value={String(i+1).padStart(2,'0')}>{name}</option>)}</NexoSelect><NexoSelect aria-label={label+' — ano'} value={year||String(now)} onChange={e=>onChange(e.target.value+'-'+(month||String(new Date().getMonth()+1).padStart(2,'0')))}>{years.map(n=><option key={n} value={String(n)}>{n}</option>)}</NexoSelect></div></div>;
}
