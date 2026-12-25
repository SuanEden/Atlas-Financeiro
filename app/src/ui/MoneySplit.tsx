import {useState} from 'react';
import {assertEntryAmount,formatBRL,parseBRL,type LocalFinancialState} from '../domain';
import {DialogFrame} from './Forms';
import {lastMonthIncome,parseSplit,serializeSplit,splitAmounts,splitGroups,splitKey,suggestedPercent,totalPercent,type MoneySplit,type SplitKey} from './money-split';
import {GoalForecast} from './GoalForecast';
import './money-split.css';

export function useMoneySplit(ownerId:string,serverId:string){
  const key=splitKey(ownerId,serverId);
  const read=()=>{try{return parseSplit(localStorage.getItem(key));}catch{return null;}};
  const [stored,setStored]=useState(()=>({key,split:read()}));
  if(stored.key!==key)setStored({key,split:read()});
  const save=(split:MoneySplit)=>{localStorage.setItem(key,serializeSplit(split));setStored({key,split});};
  return [stored.key===key?stored.split:null,save] as const;
}

type Owner={state:LocalFinancialState;today:string;ownerId:string;serverId:string};
export function MoneySplitCard({split,onEdit,...owner}:Owner&{split:MoneySplit|null;onEdit:()=>void}){
  const amounts=split?splitAmounts(split):null;
  return <><section className="mobile-home-card" aria-label="Como dividir seu dinheiro">
    <h2>Como dividir seu dinheiro</h2>
    {split&&amounts?<>
      <div className="mobile-home-pair">{splitGroups.map(g=><div key={g.key}><span>{g.label} · {split.percent[g.key]}%</span><b>{formatBRL(amounts[g.key])}</b></div>)}</div>
      <p className="mobile-home-note">Sobre uma renda de {formatBRL(split.incomeCents)} por mês.</p>
      <div className="mobile-home-links"><button type="button" className="text-button" onClick={onEdit}>Ajustar divisão</button></div>
    </>:<>
      <p className="mobile-home-note">Separe sua renda entre contas, dívidas, lazer e o que vai juntar.</p>
      <button type="button" className="button button--secondary mobile-home-report" onClick={onEdit}>Montar minha divisão</button>
    </>}
  </section>
  {split?<section className="mobile-home-card" aria-label="Suas metas"><h2>Suas metas</h2><GoalForecast split={split} {...owner}/></section>:null}</>;
}

export function MoneySplitDialog({split,state,today,ownerId,serverId,onSave,onClose}:Owner&{split:MoneySplit|null;onSave:(split:MoneySplit)=>void;onClose:()=>void}){
  const suggested=split?.incomeCents??lastMonthIncome(state,today);
  const [income,setIncome]=useState(()=>suggested>0n?formatBRL(suggested).replace(/[^\d.,]/g,''):'');
  const [percent,setPercent]=useState<Record<SplitKey,number>>(split?.percent??suggestedPercent);
  const [error,setError]=useState('');
  let cents:bigint|null=null;
  try{const value=parseBRL(income);assertEntryAmount(value);cents=value;}catch{cents=null;}
  const total=totalPercent(percent),amounts=cents?splitAmounts({incomeCents:cents,percent}):null;
  const change=(key:SplitKey,step:number)=>setPercent(old=>({...old,[key]:Math.min(100,Math.max(0,old[key]+step))}));
  function submit(){
    if(!cents){setError('Informe quanto você recebe por mês.');return;}
    if(total!==100){setError('A soma precisa dar 100%.');return;}
    try{onSave({incomeCents:cents,percent});onClose();}catch{setError('Não foi possível guardar neste aparelho.');}
  }
  return <DialogFrame title="Dividir o dinheiro" onClose={onClose}><form className="money-split" onSubmit={e=>{e.preventDefault();submit();}}>
    <label>Quanto você recebe por mês (R$)<input inputMode="decimal" placeholder="0,00" value={income} onChange={e=>{setIncome(e.target.value);setError('');}}/></label>
    {splitGroups.map(g=><div className="money-split-row" key={g.key} role="group" aria-label={g.label}>
      <div><span>{g.label}</span><b>{amounts?formatBRL(amounts[g.key]):'—'}</b></div>
      <button type="button" aria-label={'Menos em '+g.label} onClick={()=>change(g.key,-5)} disabled={percent[g.key]===0}>−</button>
      <span className="money-split-percent">{percent[g.key]}%</span>
      <button type="button" aria-label={'Mais em '+g.label} onClick={()=>change(g.key,5)} disabled={percent[g.key]===100}>+</button>
    </div>)}
    <p className={'money-split-total'+(total===100?'':' is-bad')} role="status">{total===100?'Soma: 100%':total<100?'Faltam '+(100-total)+'% para distribuir':'Passou '+(total-100)+'% do total'}</p>
    {cents&&total===100?<GoalForecast split={{incomeCents:cents,percent}} state={state} today={today} ownerId={ownerId} serverId={serverId}/>:null}
    {error?<p className="money-split-total is-bad" role="alert">{error}</p>:null}
    <button type="submit" className="button button--primary">Salvar divisão</button>
    <p className="money-split-note">É uma sugestão de planejamento que você ajusta. Não move dinheiro e fica guardada neste aparelho.</p>
  </form></DialogFrame>;
}
