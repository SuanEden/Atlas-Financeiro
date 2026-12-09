import {NexoSelect} from './NexoSelect';
const names=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
export function NexoMonthField({label,value,onChange}:{label:string;value:string;onChange:(value:string)=>void}){
 const [year,month]=value.split('-');const y=Number(year),now=new Date().getFullYear();
 const years=Array.from({length:Math.max(now+10,y)-Math.min(now-10,y)+1},(_,i)=>Math.min(now-10,y)+i);
 return <div className="nexo-month-field" role="group" aria-label={label}><span>{label}</span><div className="nexo-month-fields"><NexoSelect aria-label={label+' — mês'} value={month} onChange={e=>onChange(year+'-'+e.target.value)}>{names.map((name,i)=><option key={name} value={String(i+1).padStart(2,'0')}>{name}</option>)}</NexoSelect><NexoSelect aria-label={label+' — ano'} value={year} onChange={e=>onChange(e.target.value+'-'+month)}>{years.map(n=><option key={n} value={String(n)}>{n}</option>)}</NexoSelect></div></div>;
}
