import {formatBRL} from './money';
/* Resumo dos limites no celular (docs/padrao/limites.png). Só apresentação: os números vêm do orçamento. */
import {Plus} from 'lucide-react';
import {type Category} from '../domain';
import {CategoryRow,Donut,limitStatus} from './CommonPieces';
import {categoryStyle} from './category-style';

export type LimitRow={category:Category;spentCents:bigint;pendingCents:bigint;limitCents:bigint};

/* Limite de subcategoria já está dentro do limite da categoria de cima: não soma de novo. */
export function limitTotals(rows:readonly LimitRow[],categories:readonly Category[]){
  const limited=new Set(rows.map(r=>r.category.id));
  const covered=(c:Category)=>{const seen=new Set([c.id]);let parent=c.parentId;while(parent&&!seen.has(parent)){if(limited.has(parent))return true;seen.add(parent);parent=categories.find(x=>x.id===parent)?.parentId;}return false;};
  return rows.filter(r=>!covered(r.category)).reduce((t,r)=>({spent:t.spent+r.spentCents,pending:t.pending+r.pendingCents,limit:t.limit+r.limitCents}),{spent:0n,pending:0n,limit:0n});
}

export function LimitsOverview({rows,categories,daysLeft,onPick,onNew}:{rows:readonly LimitRow[];categories:readonly Category[];daysLeft?:number|undefined;onPick:(id:string)=>void;onNew:()=>void}){
  const total=limitTotals(rows,categories),free=total.limit-total.spent;
  const attention=rows.filter(r=>['near','over'].includes(limitStatus(r.spentCents,r.limitCents)));
  const inside=rows.filter(r=>!attention.includes(r));
  const list=(title:string,items:readonly LimitRow[])=>items.length?<section className="nx-limit-group" aria-label={title}><h3>{title}</h3>
    {items.map(r=><CategoryRow key={r.category.id} name={r.category.name} style={categoryStyle(r.category,categories)} spentCents={r.spentCents} limitCents={r.limitCents} onClick={()=>onPick(r.category.id)}/>)}</section>:null;
  return <div className="nx-limits">
    {rows.length?<>
      <Donut caption={free<0n?'passou do limite':'livre para gastar'} valueCents={free<0n?-free:free} ofCents={total.limit} slices={[{id:'free',label:'Livre',cents:free<0n?total.limit:free,color:free<0n?'var(--danger)':'var(--accent)'}]}/>
      <p className="nx-limits-used">Você usou {formatBRL(total.spent)} de {formatBRL(total.limit)}
        {daysLeft&&free>0n?<><br/>{formatBRL(free/BigInt(daysLeft))} por dia até o fim do mês</>:null}
        {total.pending>0n?<><br/>Ainda em aberto: {formatBRL(total.pending)}</>:null}</p>
      {list('Precisa de atenção',attention)}
      {list('Dentro do limite',inside)}
    </>:<p className="nx-limits-used">Nenhum limite neste mês.</p>}
    <button type="button" className="button button--primary nx-limits-new" onClick={onNew}><Plus size={20} aria-hidden="true"/>Novo limite</button>
  </div>;
}
