import {useState} from 'react';
import {NexoSelect} from './NexoSelect';
import {formatBRL,type FinancialEvent} from '../domain';
import {formatFinancialDate} from './financial-view';
export function BankRefundForm({refund,candidates,onSave,onCancel}:{refund:FinancialEvent;candidates:FinancialEvent[];onSave:(expenseId:string)=>Promise<void>;onCancel:()=>void}){
 const [id,setId]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 return <form className="stack-form" onSubmit={async e=>{e.preventDefault();if(busy||!id)return;setBusy(true);setError('');try{await onSave(id);}catch(reason){setError(reason instanceof Error?reason.message:'Vínculo não confirmado.');}finally{setBusy(false);}}}>
 <p><strong>{refund.description}</strong> · {formatBRL(refund.amountCents)} · {formatFinancialDate(refund.competenceDate)}</p>
 <p className="form-note">Confira a compra original no extrato do banco. Mesmo valor e conta não comprovam a devolução. Apenas estornos integrais com compra anterior ou no mesmo dia, nos últimos 90 dias, são elegíveis.</p>
 <label>Compra original<NexoSelect value={id} onChange={e=>setId(e.target.value)}><option value="">Selecione a compra</option>{candidates.map(c=><option key={c.id} value={c.id}>{c.description} · {formatFinancialDate(c.competenceDate)} · {formatBRL(c.amountCents)}</option>)}</NexoSelect></label>
 {!candidates.length?<p role="status">Nenhuma compra integral elegível. Confira com o gestor financeiro. Não gere outro estorno.</p>:null}
 <p className="form-note">O vínculo é local. Não gera lançamento, não altera saldo e não envia operação ao banco. O relatório líquido descontará o crédito da despesa e da renda própria; os fluxos brutos continuarão visíveis.</p>
 {error?<p className="form-error" role="alert">{error}</p>:null}
 <footer className="dialog-actions"><button type="button" className="button button--ghost" onClick={onCancel} disabled={busy}>Cancelar</button><button className="button button--primary" disabled={busy||!id}>{busy?'Confirmando…':'Confirmar estorno recebido'}</button></footer></form>;
}
