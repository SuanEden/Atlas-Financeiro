import {formatBRL,realBRL} from './money';
import {useState} from 'react';
import {assertEntryAmount,parseBRL,type LocalFinancialState} from '../domain';
import {DialogFrame} from './Forms';
import {lastMonthIncome,parseSplit,serializeSplit,splitAmounts,splitGroups,splitKey,suggestedPercent,shownPercent,unassigned,type MoneySplit,type SplitKey} from './money-split';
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
  const amounts=split?splitAmounts(split):null,left=split?unassigned(split):0n;
  return <><section className="mobile-home-card" aria-label="Como dividir seu dinheiro">
    <h2>Como dividir seu dinheiro</h2>
    {split&&amounts?<>
      <div className="mobile-home-pair">{splitGroups.map(g=><div key={g.key}><span>{g.label} · {shownPercent(amounts[g.key],split.incomeCents)}%</span><b>{formatBRL(amounts[g.key])}</b></div>)}</div>
      {left>0n?<p className="mobile-home-note">Sem destino: {formatBRL(left)}</p>:null}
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
  const [income,setIncome]=useState(()=>suggested>0n?realBRL(suggested).replace(/[^\d.,]/g,''):'');
  const [percent,setPercent]=useState<Record<SplitKey,number>>(split?.percent??suggestedPercent);
  const [fixed,setFixed]=useState<Partial<Record<SplitKey,bigint>>>(split?.fixed??{});
  const [typing,setTyping]=useState<{key:SplitKey;text:string}|null>(null);
  const [error,setError]=useState('');
  let cents:bigint|null=null;
  try{const value=parseBRL(income);assertEntryAmount(value);cents=value;}catch{cents=null;}
  const draft:MoneySplit|null=cents?{incomeCents:cents,percent,...(Object.keys(fixed).length?{fixed}:{})}:null;
  const amounts=draft?splitAmounts(draft):null,left=draft?unassigned(draft):null;
  const plain=(value:bigint)=>realBRL(value).replace(/[^\d.,]/g,'');
  /* − e + andam 5% da renda, tanto na porcentagem quanto no valor digitado */
  const change=(key:SplitKey,step:number)=>{
    const typed=fixed[key];setTyping(null);setError('');
    if(typed===undefined){setPercent(old=>({...old,[key]:Math.min(100,Math.max(0,old[key]+step))}));return;}
    if(!cents)return;
    const next=typed+cents*BigInt(step)/100n;setFixed(old=>({...old,[key]:next<0n?0n:next}));
  };
  function type(key:SplitKey,text:string){
    setTyping({key,text});setError('');
    let value=0n;
    if(text.trim()){try{value=parseBRL(text);}catch{return;}}
    if(value>=0n&&value<=99_999_999_999n)setFixed(old=>({...old,[key]:value}));
  }
  function submit(){
    if(!draft){setError('Informe quanto você recebe por mês.');return;}
    if(left!<0n){setError('A divisão passou do que você recebe.');return;}
    try{onSave(draft);onClose();}catch{setError('Não foi possível guardar neste aparelho.');}
  }
  return <DialogFrame title="Dividir o dinheiro" onClose={onClose}><form className="money-split" onSubmit={e=>{e.preventDefault();submit();}}>
    <label>Quanto você recebe por mês (R$)<input inputMode="decimal" placeholder="0,00" value={income} onChange={e=>{setIncome(e.target.value);setError('');}}/></label>
    {splitGroups.map(g=><div className="money-split-row" key={g.key} role="group" aria-label={g.label}>
      <label>{g.label}<input inputMode="decimal" placeholder="0,00" aria-label={'Valor em '+g.label} disabled={!amounts} value={typing?.key===g.key?typing.text:amounts?plain(amounts[g.key]):''}
        onFocus={e=>e.target.select()} onChange={e=>type(g.key,e.target.value)} onBlur={()=>setTyping(null)}/></label>
      <button type="button" aria-label={'Menos em '+g.label} onClick={()=>change(g.key,-5)} disabled={amounts?amounts[g.key]===0n:percent[g.key]===0}>−</button>
      <span className="money-split-percent">{amounts&&cents?shownPercent(amounts[g.key],cents):percent[g.key]}%</span>
      <button type="button" aria-label={'Mais em '+g.label} onClick={()=>change(g.key,5)} disabled={!!amounts&&!!cents&&amounts[g.key]>=cents}>+</button>
    </div>)}
    <p className={'money-split-total'+(left!==null&&left<0n?' is-bad':'')} role="status">{left===null?'Informe quanto você recebe.':left===0n?'Tudo distribuído':left>0n?'Sem destino: '+formatBRL(left):'Passou '+formatBRL(-left)+' do que você recebe'}</p>
    {left!==null&&left>0n&&amounts?<button type="button" className="button button--secondary" onClick={()=>{setTyping(null);setFixed(old=>({...old,save:amounts.save+left}));}}>Juntar o que sobrou</button>:null}
    {draft&&left!>=0n?<GoalForecast split={draft} state={state} today={today} ownerId={ownerId} serverId={serverId}/>:null}
    {error?<p className="money-split-total is-bad" role="alert">{error}</p>:null}
    <button type="submit" className="button button--primary">Salvar divisão</button>
    <p className="money-split-note">É uma sugestão de planejamento que você ajusta. Não move dinheiro e fica guardada neste aparelho.</p>
  </form></DialogFrame>;
}
