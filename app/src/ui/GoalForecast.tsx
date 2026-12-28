import {formatBRL} from './money';
import {useEffect,useState} from 'react';
import {liveQuery} from 'dexie';
import {type LocalFinancialState} from '../domain';
import {commitmentPosition,type LiabilityRecord} from '../domain/liabilities';
import {LiabilityStore} from '../application/liability-store';
import {readPlanning,planningScope} from '../planning/store';
import type {FinancialPlan} from '../planning/model';
import {splitAmounts,type MoneySplit} from './money-split';
import {forecast,monthLabelLong} from './money-goals';

type Props={split:MoneySplit;state:LocalFinancialState;today:string;ownerId:string;serverId:string};

export function GoalForecast({split,state,today,ownerId,serverId}:Props){
  const [liabilities,setLiabilities]=useState<LiabilityRecord[]|null>(null);
  const [plan,setPlan]=useState<FinancialPlan|null>(null);
  useEffect(()=>{const store=new LiabilityStore(ownerId,serverId);const sub=liveQuery(()=>store.read()).subscribe({next:setLiabilities,error:()=>setLiabilities(null)});return()=>{sub.unsubscribe();store.close();};},[ownerId,serverId]);
  useEffect(()=>{const sub=liveQuery(()=>readPlanning(ownerId,planningScope(serverId))).subscribe({next:setPlan,error:()=>setPlan(null)});return()=>sub.unsubscribe();},[ownerId,serverId]);
  if(!liabilities)return <p className="goal-forecast-note">Lendo suas dívidas cadastradas…</p>;
  const amounts=splitAmounts(split),position=commitmentPosition(liabilities,state,today);
  const debts=position.debts.totalCents+position.cards.totalCents;
  const lastDue=position.manual.dues.filter(d=>!d.superseded&&d.remainingCents>0n).reduce((max,d)=>d.date>max?d.date:max,'');
  /* usa a meta "Reserva de emergência" quando existir; senão, três meses de contas fixas */
  const goals=plan?.goals.filter(g=>g.status==='active'&&g.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('pt-BR')==='reserva de emergencia')??[];
  const goal=goals.length===1&&goals[0]?.targetCents?goals[0]:undefined;
  const target=goal?BigInt(goal.targetCents!):amounts.fixed*3n;
  const saved=goal?goal.allocations.filter(a=>!a.canceledAt).reduce((n,a)=>n+BigInt(a.cents),0n):0n;
  const result=forecast({today,debtCents:debts,debtMonthlyCents:amounts.debt,saveMonthlyCents:amounts.save,reserveTargetCents:target,reserveSavedCents:saved});
  const when=(month:string|null|undefined,done:string)=>month===undefined?done:month===null?'sem previsão':monthLabelLong(month);
  return <dl className="goal-forecast">
    <div><dt>{debts>0n?'Dívidas quitadas em':'Dívidas'}</dt><dd>{position.position.invalid.length?'conferir cadastro':when(result.debtEnd,'nenhuma cadastrada')}</dd></div>
    {debts>0n?<p className="goal-forecast-note">Faltam {formatBRL(debts)}, pagando {formatBRL(amounts.debt)} por mês.{lastDue?' Pelas parcelas cadastradas, a última é em '+monthLabelLong(lastDue.slice(0,7))+'.':''}{result.debtEnd===null?' Separe um valor para dívidas.':''}</p>:null}
    <div><dt>Reserva de {formatBRL(target)}</dt><dd>{when(result.reserveEnd,'completa')}</dd></div>
    <p className="goal-forecast-note">{goal?'Meta "Reserva de emergência", já separados '+formatBRL(saved)+'.':'Três meses das contas fixas, começando do zero.'}{amounts.debt>0n?(debts>0n?' Quitadas as dívidas, o valor delas vai para a reserva.':' Sem dívidas, o valor separado para elas também vai para a reserva.'):''} Estimativa sem juros nem rendimento.</p>
  </dl>;
}
