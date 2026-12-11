import './clean-initialization.css';
import {rehearseCleanSeed} from '../application/clean-seed';
import {useRef,useState} from 'react';
import {inspectCleanInitialization,MAX_INITIALIZATION_BYTES,type InitializationPreview} from '../application/clean-initialization';
import {formatBRL} from '../domain';
export function CleanInitializationPanel({disabled=false,owner,onApply}:{disabled?:boolean;owner:string;onApply?:(raw:string)=>Promise<string>}){
 const [preview,setPreview]=useState<InitializationPreview|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const applying=useRef(false);const sequence=useRef(0);const [source,setSource]=useState(''),[result,setResult]=useState('');
 async function choose(file:File|undefined){
  const id=++sequence.current;setPreview(null);setSource('');setResult('');setError('');setBusy(false);if(!file)return;
  setBusy(true);
  try{if(file.size>MAX_INITIALIZATION_BYTES)throw new Error('Manifesto excede 1 MiB.');const raw=await file.text();const result=await inspectCleanInitialization(raw);if(id===sequence.current){setPreview(result);setSource(raw);}}
  catch(e){if(id===sequence.current)setError(e instanceof Error?e.message:'Manifesto inválido.');}
  finally{if(id===sequence.current)setBusy(false);}
 }
 async function rehearse(){if(!source||busy||disabled)return;setBusy(true);setResult('');setError('');try{const r=await rehearseCleanSeed(source,owner);setResult('Geração temporária vazia conferida e reaberta: '+r.accounts+' contas, '+r.categories+' categorias, '+r.goals+' metas, '+r.recurrences+' recorrências, '+r.events+' lançamentos e '+r.pending+' pendências. '+r.provisionalBudgets+' limites continuam provisórios, sem mês definido. Nenhuma base ativa foi alterada.');}catch(e){setError(e instanceof Error?e.message:'Falha no ensaio.');}finally{setBusy(false);}}
 async function apply(){if(!onApply||!source||!preview||busy||disabled||applying.current)return;if(!window.confirm('Aplicar os cadastros novos e sincronizar o planejamento com a conta NEXO Bank? Nenhum histórico, saldo ou dívida será importado. Os limites ficam provisórios.'))return;applying.current=true;setBusy(true);setResult('');setError('');try{setResult(await onApply(source));setSource('');setPreview(null);}catch(e){setError(e instanceof Error?e.message:'Aplicação não confirmada. Atualize a base antes de repetir.');}finally{applying.current=false;setBusy(false);}}
 return <section className="clean-initialization" aria-labelledby="clean-initialization-title">
  <h3 id="clean-initialization-title">Conferência da configuração inicial</h3>
  <p className="form-note">Selecione o JSON de configuração inicial, não o backup histórico. Confira a prévia antes de aplicar. A configuração não executa restauração de fábrica.</p>
  <label>Arquivo JSON de configuração inicial<input type="file" accept=".json,application/json" disabled={disabled||busy} onChange={e=>void choose(e.target.files?.[0])}/></label>
  {busy?<p role="status">Conferindo manifesto…</p>:null}
  {error?<p className="form-error" role="alert">{error}</p>:null}
  {preview?<div className="clean-initialization-preview"><p role="status">Integridade e estrutura dos cadastros conferidas. Nenhum dado foi alterado.</p><div className="forecast-grid clean-initialization-stats">
  <div><span>Contas</span><strong>{preview.accounts}</strong></div><div><span>Categorias</span><strong>{preview.categories}</strong></div><div><span>Metas</span><strong>{preview.goals}</strong></div><div><span>Recorrências ativas</span><strong>{preview.activeRecurrences}</strong></div><div><span>Recorrências em rascunho</span><strong>{preview.draftRecurrences}</strong></div><div><span>Despesas recorrentes</span><strong>{formatBRL(BigInt(preview.recurringCents))}</strong></div><div><span>Limites provisórios</span><strong>{formatBRL(BigInt(preview.budgetCents))}</strong></div></div>
  <details><summary>Conferir nomes dos cadastros</summary><p>Contas: {preview.accountNames.join(', ')}</p><p>Metas: {preview.goalNames.join(', ')}</p><p>Recorrências: {preview.recurrenceNames.join(', ')}</p><p>Categorias: {preview.categoryNames.join(', ')}</p></details></div>:null}
  {preview?<button className="button button--secondary clean-initialization-run" type="button" disabled={busy||disabled||!source} onClick={()=>void rehearse()}>Ensaiar novos cadastros em base vazia</button>:null}
  {preview&&onApply?<button className="button button--primary" type="button" disabled={busy||disabled||!source} onClick={()=>void apply()}>Aplicar configuração inicial</button>:null}
  {result?<p role="status">{result}</p>:null}
  <p className="form-note">{onApply?'A aplicação exige a geração nova, vazia e sincronizada. Nenhum saldo, lançamento, dívida ou conexão bancária será criado. Limites são propostas sem mês definido.':'A aplicação exige uma geração de restauração ativa. Neste ambiente somente a conferência está disponível.'}</p>
 </section>;
}
