import {formatBRL} from './money';
import {type LocalFinancialState} from '../domain';
import {monthReport} from './month-report';

/** Categorias que subiram 30% ou mais e ao menos R$ 50 sobre os mesmos dias do mês anterior. */
export function spendingAlerts(state:LocalFinancialState,today:string){
  return monthReport(state,today.slice(0,7),today).rows
    .filter(r=>r.id&&r.before>0n&&r.now-r.before>=5000n&&r.now*10n>=r.before*13n)
    .sort((a,b)=>(a.now-a.before)<(b.now-b.before)?1:-1).slice(0,2)
    .map(r=>({id:r.id,name:r.name,now:r.now,before:r.before,percent:Number((r.now-r.before)*100n/r.before)}));
}

export function SpendingAlert({state,today,onReport}:{state:LocalFinancialState;today:string;onReport:()=>void}){
  const alerts=spendingAlerts(state,today);
  if(!alerts.length)return null;
  return <section className="spending-alert" aria-label="Gastos que subiram">
    <h2>Atenção aos gastos</h2>
    {alerts.map(a=><p key={a.id}><b>{a.name} subiu {a.percent}%</b><span>{formatBRL(a.now)} até hoje; no mês passado eram {formatBRL(a.before)} nos mesmos dias.</span></p>)}
    <button type="button" className="text-button" onClick={onReport}>Ver relatório do mês</button>
  </section>;
}
