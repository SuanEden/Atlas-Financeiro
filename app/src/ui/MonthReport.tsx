import {formatBRL} from './money';
import {useState} from 'react';
import {type LocalFinancialState} from '../domain';
import {DialogFrame} from './Forms';
import {NexoMonthField} from './NexoMonthField';
import {monthReport} from './month-report';
import './month-report.css';

const names=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const monthName=(month:string)=>names[Number(month.slice(5,7))-1]??month;

function Change({now,before,label,good}:{now:bigint;before:bigint;label:string;good:'up'|'down'}){
  const diff=now-before,better=good==='up'?diff>0n:diff<0n;
  return <div className="month-report-total"><span>{label}</span><strong>{formatBRL(now)}</strong>
    <small className={diff===0n?undefined:better?'is-good':'is-bad'}>{diff===0n?'igual a antes':formatBRL(diff<0n?-diff:diff)+(diff>0n?' a mais':' a menos')}</small></div>;
}

export function MonthReport({state,today,onClose}:{state:LocalFinancialState;today:string;onClose:()=>void}){
  const [month,setMonth]=useState(today.slice(0,7));
  const report=monthReport(state,month||today.slice(0,7),today);
  const biggest=report.rows.reduce((max,r)=>r.now>max?r.now:max,1n);
  const comparison=report.partial?'Dias 1 a '+report.day+', comparados com os dias 1 a '+report.beforeDay+' de '+monthName(report.before)+'.':'Mês inteiro, comparado com '+monthName(report.before)+'.';
  return <DialogFrame title="Relatório do mês" onClose={onClose}><div className="month-report">
    <NexoMonthField label="Mês do relatório" value={month} onChange={setMonth}/>
    <p className="month-report-note">{comparison}</p>
    <div className="month-report-totals">
      <Change label="Entrou" now={report.cash.incomeCents} before={report.previous.incomeCents} good="up"/>
      <Change label="Saiu" now={report.cash.expenseCents} before={report.previous.expenseCents} good="down"/>
    </div>
    <p className={'month-report-result'+(report.cash.resultCents<0n?' is-bad':' is-good')}>{report.cash.resultCents<0n?'Saiu '+formatBRL(-report.cash.resultCents)+' a mais do que entrou.':'Sobrou '+formatBRL(report.cash.resultCents)+'.'}</p>
    {report.rise||report.fall?<ul className="month-report-highlights">
      {report.rise?<li>Gastando <b className="is-bad">mais</b> em <b>{report.rise.name}</b>: +{formatBRL(report.rise.now-report.rise.before)}</li>:null}
      {report.fall?<li>Gastando <b className="is-good">menos</b> em <b>{report.fall.name}</b>: −{formatBRL(report.fall.before-report.fall.now)}</li>:null}
    </ul>:null}
    <h3>Por categoria</h3>
    {report.rows.map(row=><div className="month-report-row" key={row.id||'none'}>
      <div><span>{row.name}</span><b>{formatBRL(row.now)}</b></div>
      <i><i style={{width:Number((row.now<0n?0n:row.now)*100n/biggest)+'%'}}/></i>
      <small>antes {formatBRL(row.before)}</small>
    </div>)}
    {!report.rows.length?<p className="month-report-note">Nenhum gasto registrado nesses dois períodos.</p>:null}
  </div></DialogFrame>;
}
