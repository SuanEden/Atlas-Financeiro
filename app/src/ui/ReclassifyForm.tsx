import {canRememberPattern,patternKey} from '../application/category-patterns';
import {useState} from 'react';
import {NexoSelect} from './NexoSelect';
import type {Category,FinancialEvent} from '../domain';
export function ReclassifyForm({events,categories,onSave,onCancel}:{events:FinancialEvent[];categories:Category[];onSave:(categoryId:string|null,rememberPattern?:boolean)=>Promise<void>;onCancel:()=>void}){
 const [value,setValue]=useState(events.length===1?events[0]?.categoryId??'':'');
 const [remember,setRemember]=useState(false);
 const event=events.length===1?events[0]:undefined;
 const allowed=!!value&&!!event&&(event.kind==='income'||event.kind==='expense')&&canRememberPattern(event.description,{kind:event.kind,accountId:event.accountId});
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 return <form className="stack-form" onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);setError('');try{await onSave(value||null,allowed&&remember);}catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível classificar.');}finally{setBusy(false);}}}>
 <p><strong>{events.length===1?events[0]?.description:events.length+' movimentações selecionadas'}</strong></p>
 <p className="form-note">Altera apenas a classificação da visualização local. Não cria estorno, não altera valores nem movimentações originais. A classificação fica neste navegador. Exporte a cópia de classificações em Movimentações para preservá-la.</p>
 <label>Categoria correta<NexoSelect variant="category" value={value} onChange={e=>{setValue(e.target.value);setRemember(false);}}><option value="">Sem categoria</option>{categories.filter(c=>c.kind==='both'||events.every(e=>e.kind===c.kind)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</NexoSelect></label>
 {allowed?<div className="nexo-pattern-prompt"><strong>Usar como padrão nesta conta?</strong><p className="form-note">Sugere a categoria quando a mesma descrição aparecer. {event?.kind==='income'&&patternKey(event.description)==='transferencia recebida'?'Nem toda transferência é salário; confirme o pagador.':''} A escolha continua manual.</p><label className="check-field"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/> Memorizar padrão neste dispositivo</label></div>:null}
 {error?<p role="alert" className="form-error">{error}</p>:null}
 <footer className="dialog-actions"><button type="button" className="button button--ghost" disabled={busy} onClick={onCancel}>Cancelar</button><button className="button button--primary" disabled={busy}>{busy?'Salvando…':'Salvar classificação'}</button></footer>
 </form>;
}
