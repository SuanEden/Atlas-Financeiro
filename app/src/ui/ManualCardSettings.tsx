import {realBRL} from './money';
import {useState} from 'react';
import {parseBRL} from '../domain';
import type {Card} from '../domain/liabilities';

export function ManualCardSettings({card,archived,onSave}:{card:Card;archived:boolean;onSave:(value:{name:string;limitCents:string;closingDay:number;dueDay:number;archived:boolean})=>void}){
 const [name,setName]=useState(card.name);
 const [limit,setLimit]=useState(realBRL(BigInt(card.limitCents)).replace(/[^\d,.]/g,''));
 const [closing,setClosing]=useState(String(card.closingDay));
 const [due,setDue]=useState(String(card.dueDay));
 const [error,setError]=useState('');
 function save(nextArchived:boolean){
  try{
   const cents=parseBRL(limit);
   if(!name.trim()||cents<=0n||![Number(closing),Number(due)].every(n=>Number.isInteger(n)&&n>=1&&n<=31))throw Error('Confira o nome, limite e dias do cartão.');
   onSave({name:name.trim(),limitCents:cents.toString(),closingDay:Number(closing),dueDay:Number(due),archived:nextArchived});
   setError('');
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível registrar a configuração.');}
 }
 return <form className="liability-form" onSubmit={e=>{e.preventDefault();save(archived);}}>
  <label>Nome do cartão<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>
  <label>Limite (R$)<input required inputMode="decimal" value={limit} onChange={e=>setLimit(e.target.value)}/></label>
  <label>Dia de fechamento<input required type="number" min="1" max="31" value={closing} onChange={e=>setClosing(e.target.value)}/></label>
  <label>Dia de vencimento<input required type="number" min="1" max="31" value={due} onChange={e=>setDue(e.target.value)}/></label>
  <p className="form-note liability-full">As alterações são acrescentadas ao histórico. Compras e pagamentos existentes não são reescritos. A sincronização depende da conexão e da autorização da conta.</p>
  {error?<p role="alert">{error}</p>:null}
  <div className="liability-toolbar liability-full">
   <button className="button button--primary" type="submit">Salvar alterações</button>
   <button className="button button--secondary" type="button" onClick={()=>save(!archived)}>{archived?'Reativar cartão':'Arquivar cartão'}</button>
  </div>
 </form>;
}
