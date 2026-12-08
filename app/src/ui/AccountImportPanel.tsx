import {useRef,useState,type ChangeEvent} from 'react';
import {accountImportKey,parseAccountImport,type AccountImportRow} from '../application/account-import';
import type {Account} from '../domain';
import {accountKindLabels,availabilityLabels} from './financial-view';
export function AccountImportPanel({accounts,disabled,onImport}:{accounts:Account[];disabled:boolean;onImport:(rows:AccountImportRow[])=>Promise<{created:number;skipped:number}>}){
 const [rows,setRows]=useState<AccountImportRow[]>([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[running,setRunning]=useState(false);
 const lock=useRef(false),request=useRef(0);
 async function selectFile(e:ChangeEvent<HTMLInputElement>){
  const token=++request.current;setRows([]);setError('');setNotice('');const file=e.target.files?.[0];if(!file)return;
  try{if(file.size>65536)throw new Error('Arquivo acima de 64 KiB.');const parsed=parseAccountImport(await file.text());if(token===request.current)setRows(parsed);}
  catch(reason){if(token===request.current)setError(reason instanceof Error?reason.message:'Arquivo inválido.');}
 }
 const existing=new Set(accounts.map(a=>accountImportKey(a.name)));
 async function apply(){
  if(lock.current||disabled||!rows.length)return;lock.current=true;setRunning(true);setError('');setNotice('');
  try{const result=await onImport(rows);setNotice(result.created+' conta(s) criada(s); '+result.skipped+' já existente(s), preservada(s).');setRows([]);}
  catch(reason){setError(reason instanceof Error?reason.message:'Importação interrompida.');}
  finally{setRunning(false);lock.current=false;}
 }
 return <details className="scope-panel recovery-panel"><summary>Importar contas por JSON</summary><div className="stack-form">
 <p>Adiciona contas sem informar saldo inicial. Não substitui dados, não reativa contas arquivadas e não conecta bancos.</p>
 <label>Arquivo JSON de contas<input type="file" accept=".json,application/json" disabled={disabled||running} onChange={e=>void selectFile(e)}/></label>
 {rows.length?<><ul>{rows.map(row=><li key={row.name}><strong>{row.name}</strong> · {accountKindLabels[row.kind]} · {availabilityLabels[row.availability]}{existing.has(accountImportKey(row.name))?' · Já existente (ignorar)':' · Nova'}</li>)}</ul><button type="button" className="button button--primary" disabled={disabled||running} onClick={()=>void apply()}>{running?'Importando…':'Confirmar importação de contas'}</button></>:null}
 {error?<p role="alert" className="form-error">{error}</p>:null}{notice?<p role="status">{notice}</p>:null}
 </div></details>;
}
