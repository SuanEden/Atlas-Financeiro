import type {LocalFinancialState} from '../domain';
import {calculateSafeSpend,calculateFinancialForecast,hasReconciledOpeningBalance,isEntitySelectable} from '../domain';
import {classificationQueue} from '../ui/classification';
export type NexoAction={id:string;title:string;description:string;destination:'review'|'planning'|'accounts'|'backup';count:number};
/** Derived actions only. No task data is stored or transmitted, and no transaction is modified. */
export function financialActions(state:LocalFinancialState,today:string):NexoAction[]{
 const pending=classificationQueue(state).reduce((n,g)=>n+g.items.length,0);
 const unbalanced=state.accounts.filter(a=>isEntitySelectable(state.entityLifecycles??[],a.userId,'account',a.id)&&!hasReconciledOpeningBalance(state,a.id)).length;
 const obligations=calculateFinancialForecast(state,today.slice(0,7),6).items.filter(i=>i.obligation).length;
 const safe=calculateSafeSpend(state,today);
 const actions:NexoAction[]=[];
 if(unbalanced)actions.push({id:'reconcile',title:'Conciliar saldos das contas',description:'Contas ativas que precisam de saldo inicial confirmado.',destination:'accounts',count:unbalanced});
 if(pending)actions.push({id:'classify',title:'Classificar despesas',description:'Revisar categorias sem modificar o histórico de caixa.',destination:'review',count:pending});
 if(obligations)actions.push({id:'obligations',title:'Conferir compromissos previstos',description:'Obrigações registradas no horizonte de seis meses.',destination:'planning',count:obligations});
 if(state.outbox.length)actions.push({id:'sync',title:'Conferir operações locais',description:'Verificar confirmação e eventuais conflitos na Central de dados.',destination:'backup',count:state.outbox.length});
 if(safe.shortfallCents!==undefined&&safe.shortfallCents>0n)actions.push({id:'shortfall',title:'Revisar estimativa de caixa',description:'A estimativa conservadora indica insuficiência para os compromissos registrados.',destination:'planning',count:1});
 return actions;
}
