/* Peças comuns do novo layout (etapa 1 de docs/PLANO_LAYOUT_CELULAR.md). Ainda não usadas nas telas. */
import {Check} from 'lucide-react';
import {formatBRL} from '../domain';
import type {CategoryStyle} from './category-style';
import './common-pieces.css';

export function limitStatus(spent:bigint,limit:bigint|undefined):'free'|'ok'|'near'|'over'{
  if(limit===undefined)return 'free';
  return spent>limit?'over':spent*10n>=limit*8n?'near':'ok';
}

export function CategoryRow({name,style:{color,Icon},spentCents,limitCents,onClick}:{name:string;style:CategoryStyle;spentCents:bigint;limitCents?:bigint|undefined;onClick?:()=>void}){
  const status=limitStatus(spentCents,limitCents);
  const spent=spentCents>0n?spentCents:0n;
  const width=limitCents===undefined||limitCents<=0n?0:Number(spent>=limitCents?100n:spent*100n/limitCents);
  const body=<>
    <span className="nx-cat-icon" aria-hidden="true"><Icon size={20}/></span>
    <span className="nx-cat-main">
      <span className="nx-cat-line"><b>{name}</b><b>{formatBRL(spentCents)}</b></span>
      {limitCents!==undefined?<>
        <span className="nx-cat-bar" aria-hidden="true"><span style={{width:width+'%'}}/></span>
        <small>{status==='over'?<em>Passou do limite · </em>:status==='near'?<em>Perto do limite · </em>:null}de {formatBRL(limitCents)}</small>
      </>:<small>Sem limite</small>}
    </span>
  </>;
  const props={className:'nx-cat-row is-'+status,style:{'--cat':color} as React.CSSProperties};
  return onClick?<button type="button" {...props} onClick={onClick}>{body}</button>:<div {...props}>{body}</div>;
}

export type DonutSlice={id:string;label:string;cents:bigint;color:string};
/* Só valores positivos entram na rosca; o total no centro é o mesmo das fatias. */
export function Donut({slices,caption,valueCents,ofCents}:{slices:readonly DonutSlice[];caption:string;valueCents?:bigint;ofCents?:bigint}){
  const rows=slices.filter(s=>s.cents>0n),total=rows.reduce((sum,s)=>sum+s.cents,0n);
  /* com ofCents, as fatias são parte de um todo maior e o centro mostra valueCents */
  const whole=ofCents!==undefined&&ofCents>total?ofCents:total,shown=valueCents??total;
  let start=0;
  return <figure className="nx-donut" aria-label={caption+' '+formatBRL(shown)+(rows.length?': '+rows.map(s=>s.label+' '+formatBRL(s.cents)).join(', '):'')} role="img">
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <circle className="nx-donut-track" cx="60" cy="60" r="50"/>
      {rows.map(s=>{const size=Number(s.cents*100000n/whole)/1000,offset=start;start+=size;
        return <circle key={s.id} cx="60" cy="60" r="50" pathLength="100" stroke={s.color} strokeDasharray={size+' '+(100-size)} strokeDashoffset={-offset}/>;})}
    </svg>
    <figcaption aria-hidden="true"><small>{caption}</small><strong>{formatBRL(shown)}</strong></figcaption>
  </figure>;
}

/* "saved" só deve ser passado depois da gravação confirmada. */
export function SaveButton({state='idle',label='Salvar',missing,type='submit',onClick}:{state?:'idle'|'saving'|'saved';label?:string;missing?:string|undefined;type?:'submit'|'button';onClick?:()=>void}){
  return <button type={type} className={'button button--primary nx-save is-'+state} disabled={state!=='idle'||!!missing} aria-live="polite" onClick={onClick}>
    {state==='saving'?'Salvando…':state==='saved'?<><Check size={18} aria-hidden="true"/>Salvo</>:missing??label}
  </button>;
}

export function Skeleton({rows=3}:{rows?:number}){
  return <div className="nx-skeleton" role="status" aria-label="Carregando">{Array.from({length:rows},(_,i)=><span key={i}/>)}</div>;
}

export function LoadError({message,onRetry}:{message:string;onRetry:()=>void}){
  return <div className="nx-load-error" role="alert"><p>{message}</p><button type="button" className="button button--secondary" onClick={onRetry}>Tentar de novo</button></div>;
}
