import {useRef,useState} from 'react';
import type {BudgetSyncView} from './use-budget-sync';
export function BudgetBackupPanel({sync}:{sync:BudgetSyncView}){
 const [json,setJson]=useState(''),[summary,setSummary]=useState(''),[approved,setApproved]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const request=useRef(0);
 async function download(){setError('');try{const data=await sync.exportBackup();const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='atlas-orcamentos-backup.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice('Cópia de orçamento exportada. Guarde-a em local privado.');}catch(e){setError(e instanceof Error?e.message:'Falha na exportação.');}}
 async function choose(file:File|undefined){const token=++request.current;setJson('');setSummary('');setApproved(false);setError('');setNotice('');if(!file)return;try{if(file.size>5*1024*1024)throw new Error('Cópia excede 5 MiB.');const text=await file.text();const data=await sync.previewBackup(text);if(token!==request.current)return;setJson(text);setSummary((data.confirmed?.length??0)+' revisões confirmadas · '+data.pending.length+' alterações pendentes · '+data.dismissed.length+' tentativas preservadas.');}catch(e){if(token===request.current)setError(e instanceof Error?e.message:'Arquivo inválido.');}}
 async function restore(){if(!approved||!json||busy)return;setBusy(true);setError('');try{await sync.restoreBackup(json);setApproved(false);setNotice('Cópia local recuperada. A nuvem será conferida antes de transmitir qualquer pendência.');}catch(e){setError(e instanceof Error?e.message:'Recuperação recusada.');}finally{setBusy(false);}}
 return <details className="budget-backup"><summary>Backup de orçamentos</summary>
  <p className="form-note">Arquivo independente do backup de lançamentos. Inclui histórico confirmado, pendências e tentativas preservadas. Não contém autenticação nem criptografia; somente a mesma conta e servidor podem recuperar. Uma cópia diferente nunca substitui a atual.</p>
  <button type="button" className="button button--secondary" disabled={busy||sync.snapshot?.confirmed==null} onClick={()=>void download()}>Baixar backup de orçamentos</button>
  <label className="recovery-file">Arquivo de orçamento<input type="file" aria-label="Arquivo de orçamento" accept=".json,application/json" disabled={busy} onChange={e=>void choose(e.target.files?.[0])}/></label>
  {summary?<><p role="status">{summary}</p><label className="recovery-confirm"><input type="checkbox" checked={approved} disabled={busy} onChange={e=>setApproved(e.target.checked)}/>Autorizo recuperar esta cópia local; pendências compatíveis poderão ser enviadas após conferência da nuvem.</label><button type="button" className="button button--secondary" disabled={busy||!approved} onClick={()=>void restore()}>Recuperar orçamento</button></>:null}
  {error?<p role="alert" className="form-error">{error}</p>:null}{notice?<p role="status">{notice}</p>:null}
 </details>;
}
