import {useRef,useState} from 'react';
import {inspectCleanInitialization,MAX_INITIALIZATION_BYTES,type InitializationPreview} from '../application/clean-initialization';
import {formatBRL} from '../domain';
export function CleanInitializationPanel({disabled=false}:{disabled?:boolean}){
 const [preview,setPreview]=useState<InitializationPreview|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const sequence=useRef(0);
 async function choose(file:File|undefined){
  const id=++sequence.current;setPreview(null);setError('');setBusy(false);if(!file)return;
  setBusy(true);
  try{if(file.size>MAX_INITIALIZATION_BYTES)throw new Error('Manifesto excede 1 MiB.');const result=await inspectCleanInitialization(await file.text());if(id===sequence.current)setPreview(result);}
  catch(e){if(id===sequence.current)setError(e instanceof Error?e.message:'Manifesto inválido.');}
  finally{if(id===sequence.current)setBusy(false);}
 }
 return <section className="scope-panel" aria-labelledby="clean-initialization-title">
  <h3 id="clean-initialization-title">Conferência da configuração inicial</h3>
  <p className="form-note">Selecione o manifesto de configuração inicial, não o backup histórico. Esta conferência é local e não envia, apaga ou cadastra registros.</p>
  <label>Arquivo JSON de configuração inicial<input type="file" accept=".json,application/json" disabled={disabled||busy} onChange={e=>void choose(e.target.files?.[0])}/></label>
  {busy?<p role="status">Conferindo manifesto…</p>:null}
  {error?<p className="form-error" role="alert">{error}</p>:null}
  {preview?<div><p role="status">Integridade e estrutura dos cadastros conferidas. Nenhum dado foi alterado.</p><div className="forecast-grid">
  <div><span>Contas</span><strong>{preview.accounts}</strong></div><div><span>Categorias</span><strong>{preview.categories}</strong></div><div><span>Metas</span><strong>{preview.goals}</strong></div><div><span>Recorrências ativas</span><strong>{preview.activeRecurrences}</strong></div><div><span>Recorrências em rascunho</span><strong>{preview.draftRecurrences}</strong></div><div><span>Despesas recorrentes</span><strong>{formatBRL(BigInt(preview.recurringCents))}</strong></div><div><span>Limites provisórios</span><strong>{formatBRL(BigInt(preview.budgetCents))}</strong></div></div>
  <details><summary>Conferir nomes dos cadastros</summary><p>Contas: {preview.accountNames.join(', ')}</p><p>Metas: {preview.goalNames.join(', ')}</p><p>Recorrências: {preview.recurrenceNames.join(', ')}</p><p>Categorias: {preview.categoryNames.join(', ')}</p></details></div>:null}
  <p className="form-note"><strong>Reinicialização e aplicação indisponíveis nesta etapa.</strong> A troca de geração, o bloqueio de clientes antigos e a validação da base vazia ainda precisam ser implementados. Não limpe o armazenamento do navegador para tentar reiniciar a nuvem.</p>
 </section>;
}
