import {formatBRL} from './money';
import {type LocalFinancialState} from '../domain';
import {subscriptions} from './subscriptions';

export function SubscriptionsCard({state,owner,today}:{state:LocalFinancialState;owner:string;today:string}){
  const rows=subscriptions(state,owner,today);
  if(!rows.length)return null;
  const total=rows.reduce((sum,r)=>sum+r.cents,0n);
  return <details className="subscriptions-card">
    <summary><span>Assinaturas e cobranças repetidas</span><b>{formatBRL(total)} por mês</b></summary>
    {rows.map(r=><p key={r.key}><span>{r.name}<small>perto do dia {r.day}</small></span><b>{formatBRL(r.cents)}</b></p>)}
    <p className="subscriptions-note">Encontradas pelo histórico: cobradas em 3 dos últimos 4 meses. No ano dá {formatBRL(total*12n)}.</p>
  </details>;
}
