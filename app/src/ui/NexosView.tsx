import {financialActions} from '../application/nexos-actions';
import {CalendarDays,Cloud,Tags,WalletCards} from 'lucide-react';
import type {LocalFinancialState} from '../domain';
import {classificationQueue} from './classification';
import {NexoTasksLink} from './NexoTasksLink';
export type NexoDestination='review'|'planning'|'personal'|'backup'|'accounts';
export function NexosView({state,today,onNavigate}:{state:LocalFinancialState;today:string;onNavigate:(target:NexoDestination)=>void}){
 const pending=classificationQueue(state).reduce((sum,group)=>sum+group.items.length,0);
 const actions=financialActions(state,today);
 const cards=[
  {id:'review' as const,icon:Tags,title:'Revisar despesas',description:pending+' movimentação(ões) sem categoria'},
  {id:'planning' as const,icon:CalendarDays,title:'Planejamento financeiro',description:'Orçamentos, dívidas e cartões'},
  {id:'personal' as const,icon:CalendarDays,title:'Plano pessoal',description:'Metas e compromissos planejados'},
  {id:'backup' as const,icon:Cloud,title:'Central de dados',description:state.outbox.length+' operação(ões) na fila local'},
  {id:'accounts' as const,icon:WalletCards,title:'Contas',description:'Saldos e conciliação'},
 ];
 return <section className="page-content nexos-page" aria-labelledby="nexos-title">
  <header className="page-heading"><div><p className="section-kicker">ORGANIZAÇÃO E PRODUTIVIDADE</p><h1 id="nexos-title">Nexos</h1><p>Central de ações financeiras e acesso ao Nexo Listas.</p></div></header>
  <div className="nexos-grid">{cards.map(({id,icon:Icon,title,description})=><button className="nexos-action" type="button" key={id} onClick={()=>onNavigate(id)}><Icon size={23} aria-hidden="true"/><strong>{title}</strong><span>{description}</span><small>Abrir área</small></button>)}</div>
  <section className="nexos-external" aria-labelledby="nexos-priorities"><h2 id="nexos-priorities">Ações sugeridas</h2><p>Geradas a partir da base financeira atual; não são tarefas sincronizadas com o Nexo Listas.</p>{actions.length?<div className="nexos-task-list">{actions.map(action=><article key={action.id}><div><strong>{action.title} · {action.count}</strong><small>{action.description}</small></div><button className="button button--secondary" type="button" onClick={()=>onNavigate(action.destination)}>Resolver</button></article>)}</div>:<p>Nenhuma ação financeira identificada pelas verificações atuais.</p>}</section>
  <section className="nexos-external"><h2>Nexo Listas</h2><p>Seu ambiente de tarefas continua separado. A abertura do Nexo não envia dados financeiros nem sincroniza tarefas automaticamente.</p><NexoTasksLink placement="menu"/></section>
 </section>;
}
