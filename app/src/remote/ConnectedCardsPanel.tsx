import {useEffect,useState,useRef,useCallback} from 'react';
import {CreditCard,RefreshCw} from 'lucide-react';
import {formatBRL} from '../domain';
import {formatFinancialDate} from '../ui/financial-view';
import {connectedCards,type ConnectedCard} from '../application/connected-cards';
import {banks} from './bank-connections';
type Reader={readBank(resource:'accounts',id:string):Promise<unknown>};
type Result={bank:string;cards:ConnectedCard[];error:boolean;partial:boolean};
const money=(v:bigint|null)=>v===null?'Não informado':formatBRL(v);
const date=(v:string|null)=>v===null?'Não informado':formatFinancialDate(v);
export function ConnectedCardsPanel({controller,online}:{controller:Reader;online:boolean}){
 const [results,setResults]=useState<Result[]>([]),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);
 const generation=useRef(0);
 const refresh=useCallback(async()=>{
  if(!online||navigator.onLine===false)return;
  const epoch=++generation.current;setBusy(true);
  const next=await Promise.all(banks.map(async bank=>{
   try{const result=connectedCards(await controller.readBank('accounts',bank.id),bank.name,bank.id);return {bank:bank.name,...result,error:false};}
   catch{return {bank:bank.name,cards:[],error:true,partial:false};}
  }));
  if(generation.current!==epoch)return;
  setResults(next);setLoaded(true);setBusy(false);
 },[controller,online]);
 useEffect(()=>{if(!online){generation.current++;setBusy(false);setResults([]);setLoaded(false);return;}void refresh();const run=()=>void refresh();window.addEventListener('online',run);return()=>{generation.current++;window.removeEventListener('online',run);};},[online,refresh]);
 const cards=results.flatMap(result=>result.cards);
 const failures=results.filter(result=>result.error||result.partial);
 return <section className="connected-cards" aria-label="Cartões conectados ao banco"><div className="section-heading"><div><p className="section-kicker">Open Finance · Pluggy</p><h3>Cartões conectados</h3></div><button type="button" className="button button--secondary" disabled={busy||!online} onClick={()=>void refresh()}><RefreshCw size={16}/>Atualizar cartões</button></div>
 <p className="form-note">Identificados automaticamente nas conexões bancárias autorizadas. Os valores abaixo são informados pelo banco e não são somados às faturas manuais ou ao saldo disponível das contas.</p>
 {!online?<p className="form-note">Entre online para consultar os cartões conectados.</p>:busy?<p role="status">Consultando cartões dos bancos…</p>:loaded&&cards.length===0&&failures.length===0?<p className="compact-empty">Nenhum cartão de crédito retornado pelos bancos conectados.</p>:null}
 {failures.length>0?<p className="warning-copy" role="alert">Consulta incompleta em {failures.map(r=>r.bank).join(', ')}. Confira a conexão em Bancos ou tente atualizar.</p>:null}
 <div className="connected-card-grid">{cards.map(c=><article className="connected-credit-card" key={c.bank+':'+c.id}>
 <div className="connected-card-head"><CreditCard size={25}/><div><strong>{c.name}</strong><small>{c.bank}{c.brand?' · '+c.brand:''}{c.lastFour?' · Final '+c.lastFour:''}</small></div><span className="connected-card-tag">Banco</span></div>
 <div className="connected-card-balance"><span>Saldo em aberto informado</span><strong>{money(c.balanceCents)}</strong></div>
 <div className="connected-card-values"><span>Limite total <b>{money(c.limitCents)}</b></span><span>Limite disponível <b>{money(c.availableCents)}</b></span><span>Vencimento informado <b>{date(c.dueDate)}</b></span><span>Fechamento informado <b>{date(c.closingDate)}</b></span></div>
 <p className="form-note">{c.status==='BLOCKED'?'Bloqueado · ':c.status==='CANCELLED'?'Cancelado · ':''}{c.updatedAt?'Dados bancários de '+new Date(c.updatedAt).toLocaleString('pt-BR'):'Data de atualização não informada'}</p>
 </article>)}</div></section>;
}
