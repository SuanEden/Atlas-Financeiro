import {validKeyword,containsPhrase} from '../application/keyword-rules';
import {canRememberPattern,patternKey} from '../application/category-patterns';
import {useState} from 'react';
import {NexoSelect} from './NexoSelect';
import {Search,Tag} from 'lucide-react';
import {usePhone} from './use-phone';
import {categoryStyle} from './category-style';
import {merchantName} from './PhoneLists';
import {formatBRL} from '../domain';
import type {Category,FinancialEvent} from '../domain';
export function ReclassifyForm({events,categories,popular=[],onSave,onCancel}:{popular?:string[];events:FinancialEvent[];categories:Category[];onSave:(categoryId:string|null,rememberPattern?:boolean,keyword?:string)=>Promise<void>;onCancel:()=>void}){
 const [value,setValue]=useState(events.length===1?events[0]?.categoryId??'':'');
 const [remember,setRemember]=useState(false);
 const [keyword,setKeyword]=useState(''),[learnKeyword,setLearnKeyword]=useState(false);
 const event=events.length===1?events[0]:undefined;
 const allowed=!!value&&!!event&&(event.kind==='income'||event.kind==='expense')&&canRememberPattern(event.description,{kind:event.kind,accountId:event.accountId});
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const phone=usePhone(),[showAll,setShowAll]=useState(false);
 const usable=categories.filter(c=>c.kind==='both'||events.every(e=>e.kind===c.kind));
 /* fixado na abertura, para os botões não trocarem de lugar ao tocar */
 const [initial]=useState(value);
 const chips=[initial,...popular,...usable.map(c=>c.id)].filter((id,i,all)=>usable.some(c=>c.id===id)&&all.indexOf(id)===i).slice(0,5).map(id=>usable.find(c=>c.id===id)!);
 if(value&&!chips.some(c=>c.id===value)){const chosen=usable.find(c=>c.id===value);if(chosen)chips[Math.max(0,chips.length-1)]=chosen;}
 const choose=(id:string)=>{setValue(id);setRemember(false);setLearnKeyword(false);};
 const select=<NexoSelect variant="category" aria-label="Categoria correta" value={value} onChange={e=>choose(e.target.value)}><option value="">Sem categoria</option>{usable.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</NexoSelect>;
 const submit=async(e:{preventDefault:()=>void})=>{e.preventDefault();if(busy)return;setBusy(true);setError('');try{if(learnKeyword&&(!event||!validKeyword(keyword)||!containsPhrase(event.description,keyword)))throw new Error('Escolha uma palavra específica presente na descrição.');await onSave(value||null,allowed&&remember&&!learnKeyword,learnKeyword&&value?keyword:undefined);}catch(reason){setError(reason instanceof Error?reason.message:'Não foi possível classificar.');}finally{setBusy(false);}};
 if(phone)return <form className="stack-form nx-cat" onSubmit={submit}>
 <p className="nx-cat-who"><b>{event?merchantName(event.description):events.length+' movimentações selecionadas'}</b>{event?<span>{formatBRL(event.amountCents)}</span>:null}</p>
 <fieldset className="nx-chips"><legend>Qual é a categoria?</legend>
  {chips.map(c=>{const style=categoryStyle(c,categories),Icon=style.Icon;return <button type="button" key={c.id} aria-pressed={value===c.id} onClick={()=>choose(c.id)}><Icon size={26} style={{color:style.color}} aria-hidden="true"/><span>{c.name}</span></button>;})}
  <button type="button" aria-expanded={showAll} onClick={()=>setShowAll(v=>!v)}>{showAll?<Tag size={26} aria-hidden="true"/>:<Search size={26} aria-hidden="true"/>}<span>Todas</span></button>
 </fieldset>
 {showAll||!chips.length?select:null}
 {allowed?<label className="nx-switch"><span><b>Lembrar desta loja</b><small>Os próximos já vêm com essa sugestão{event?.kind==='income'&&patternKey(event.description)==='transferencia recebida'?'. Nem toda transferência é salário; confirme o pagador':''}</small></span><input type="checkbox" role="switch" aria-label="Lembrar desta loja" checked={remember} onChange={e=>setRemember(e.target.checked)}/></label>:null}
 {value&&event&&(event.kind==='expense'||event.kind==='income')?<><label className="nx-switch"><span><b>Lembrar por palavra</b><small>Vale para descrições com a mesma palavra</small></span><input type="checkbox" role="switch" aria-label="Lembrar por palavra" checked={learnKeyword} onChange={e=>{setLearnKeyword(e.target.checked);if(e.target.checked)setRemember(false);}}/></label>{learnKeyword?<label>Palavra ou expressão da descrição<input value={keyword} onChange={e=>setKeyword(e.target.value)} placeholder="Ex.: Uber Trip" maxLength={100}/></label>:null}</>:null}
 {error?<p role="alert" className="form-error">{error}</p>:null}
 <button className="button button--primary nx-cat-save" disabled={busy}>{busy?'Salvando…':'Salvar'}</button>
 <p className="nx-cat-hint">Só muda a categoria. Os valores não mudam.</p>
 </form>;
 return <form className="stack-form" onSubmit={submit}>
 <p><strong>{events.length===1?events[0]?.description:events.length+' movimentações selecionadas'}</strong></p>
 <p className="form-note">Altera apenas a classificação da visualização local. Não cria estorno, não altera valores nem movimentações originais. A classificação fica neste navegador. Exporte a cópia de classificações em Movimentações para preservá-la.</p>
 <label>Categoria correta<NexoSelect variant="category" value={value} onChange={e=>{setValue(e.target.value);setRemember(false);setLearnKeyword(false);}}><option value="">Sem categoria</option>{categories.filter(c=>c.kind==='both'||events.every(e=>e.kind===c.kind)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</NexoSelect></label>
 {allowed?<div className="nexo-pattern-prompt"><strong>Usar como padrão nesta conta?</strong><p className="form-note">Sugere a categoria quando a mesma descrição aparecer. {event?.kind==='income'&&patternKey(event.description)==='transferencia recebida'?'Nem toda transferência é salário; confirme o pagador.':''} A escolha continua manual.</p><label className="check-field"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/> Memorizar padrão neste dispositivo</label></div>:null}
 {value&&event&&(event.kind==='expense'||event.kind==='income')?<div className="nexo-pattern-prompt"><label className="check-field"><input type="checkbox" checked={learnKeyword} onChange={e=>{setLearnKeyword(e.target.checked);if(e.target.checked)setRemember(false);}}/> Reconhecer por palavra-chave</label>{learnKeyword?<label>Palavra ou expressão da descrição<input value={keyword} onChange={e=>setKeyword(e.target.value)} placeholder="Ex.: Uber Trip" maxLength={100}/><small>Autorização para sugerir nesta conta. Você confirma cada aplicação.</small></label>:null}</div>:null}
 {error?<p role="alert" className="form-error">{error}</p>:null}
 <footer className="dialog-actions"><button type="button" className="button button--ghost" disabled={busy} onClick={onCancel}>Cancelar</button><button className="button button--primary" disabled={busy}>{busy?'Salvando…':'Salvar classificação'}</button></footer>
 </form>;
}
