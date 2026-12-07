import {assertIsoDate,type DatePeriod} from '../domain';
import {financialMonthPeriod,formatFinancialDate} from './financial-view';

export type PeriodPreset='current'|'previous'|'last3'|'last6'|'year';
export const periodPresets:{id:PeriodPreset;label:string}[]=[
 {id:'current',label:'Este mês'},{id:'previous',label:'Mês anterior'},
 {id:'last3',label:'Últimos 3 meses'},{id:'last6',label:'Últimos 6 meses'},{id:'year',label:'Este ano'}
];
export function validPeriod(start:string,end:string):DatePeriod {
 assertIsoDate(start);assertIsoDate(end);
 if(start>end)throw new Error('A data inicial deve ser anterior ou igual à final.');
 return {start,end};
}
export function monthShift(today:string,offset:number):string {
 assertIsoDate(today);
 const index=Number(today.slice(0,4))*12+Number(today.slice(5,7))-1+offset;
 const year=Math.floor(index/12),month=index-year*12+1;
 if(year<1||year>9999)throw new Error('Ano fora do intervalo suportado.');
 return String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0')+'-01';
}
export function presetPeriod(today:string,preset:PeriodPreset):DatePeriod {
 const current=financialMonthPeriod(today);
 if(preset==='current')return current;
 if(preset==='previous')return financialMonthPeriod(monthShift(today,-1));
 if(preset==='year')return validPeriod(today.slice(0,4)+'-01-01',today.slice(0,4)+'-12-31');
 return validPeriod(monthShift(today,preset==='last3'?-2:-5),current.end);
}
export function parseBrazilianDate(text:string):string {
 const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
 if(!m)throw new Error('Informe datas no formato DD/MM/AAAA.');
 const iso=m[3]+'-'+m[2]+'-'+m[1];
 try{assertIsoDate(iso);}catch{throw new Error('Informe uma data válida.');}
 return iso;
}
export function maskBrazilianDate(text:string):string {
 const digits=text.replace(/\D/g,'').slice(0,8);
 return digits.length<=2?digits:digits.length<=4?digits.slice(0,2)+'/'+digits.slice(2):digits.slice(0,2)+'/'+digits.slice(2,4)+'/'+digits.slice(4);
}
export const samePeriod=(a:DatePeriod|null,b:DatePeriod|null)=>a===null||b===null?a===b:a.start===b.start&&a.end===b.end;
export function isWholeMonth(period:DatePeriod):boolean {
 return samePeriod(period,financialMonthPeriod(period.start));
}
export function periodLabel(period:DatePeriod|null):string {
 if(!period)return 'Todos os períodos';
 if(isWholeMonth(period)){
  const names=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  return names[Number(period.start.slice(5,7))-1]+' de '+period.start.slice(0,4);
 }
 return formatFinancialDate(period.start)+' – '+formatFinancialDate(period.end);
}
export const dateInPeriod=(date:string,period:DatePeriod|null)=>!period||(date>=period.start&&date<=period.end);
