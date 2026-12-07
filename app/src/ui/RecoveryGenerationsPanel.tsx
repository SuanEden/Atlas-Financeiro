import {useState} from 'react';
import {RecoveryGenerations,type RecoveryGeneration} from '../application/recovery-generations';
export function RecoveryGenerationsPanel({owner,server,source,disabled=false}:{owner:string;server:string;source:string;disabled?:boolean}){
 const [rows,setRows]=useState<RecoveryGeneration[]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function run(fn:(store:RecoveryGenerations)=>Promise<void>){
  if(busy||disabled)return;
  setBusy(true);setError('');setNotice('');
  const store=new RecoveryGenerations(owner,server);
  try{await fn(store);setRows(await store.list());}catch(e){setError(e instanceof Error?e.message:'Não foi possível conferir as gerações.');}finally{store.close();setBusy(false);}
 }
 function download(id:string,json:string){const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='atlas-geracao-'+id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <details className="budget-backup"><summary>Gerações isoladas de recuperação (I4 experimental)</summary>
 <p className="form-note">Armazena até três cópias verificadas neste navegador, sem criptografia própria. Nenhuma geração é ativada, enviada à nuvem ou usada para substituir a base financeira. Guarde também um arquivo externo.</p>
 <div className="auxiliary-sync-actions"><button type="button" className="button button--secondary" disabled={busy||disabled} onClick={()=>void run(async()=>{})}>Consultar gerações</button>
 <button type="button" className="button button--secondary" disabled={busy||disabled||!source} onClick={()=>{if(window.confirm('Guardar uma cópia financeira sem criptografia própria neste navegador?'))void run(async store=>{await store.stage(source);setNotice('Geração isolada armazenada. Base ativa preservada.');});}}>Preparar geração isolada</button></div>
 {rows?.length===0?<p>Nenhuma geração armazenada.</p>:null}
 {rows?.map(row=><div className="bank-import-match" key={row.id}><strong>{new Date(row.createdAt).toLocaleString('pt-BR')}</strong><small>{row.summary.events} lançamentos · {row.summary.pending} pendências · {row.summary.liabilities} obrigações</small><div className="auxiliary-sync-actions"><button type="button" className="button button--secondary" disabled={busy||disabled} onClick={()=>void run(async store=>download(row.id,await store.read(row.id)))}>Conferir e baixar geração</button><button type="button" className="button button--secondary" disabled={busy||disabled} onClick={()=>{if(window.confirm('Remover somente esta cópia isolada? A base ativa não será alterada.'))void run(async store=>{await store.remove(row.id);setNotice('Cópia isolada removida.');});}}>Remover cópia</button></div></div>)}
 {error?<p role="alert">{error}</p>:null}{notice?<p role="status">{notice}</p>:null}</details>;
}
