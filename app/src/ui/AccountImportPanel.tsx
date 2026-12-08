import {useRef,useState,type ChangeEvent} from 'react';
import {classifyAccountImport,parseAccountImport,type AccountImportRow} from '../application/account-import';
import type {Account,EntityLifecycleRecord} from '../domain';
import {accountKindLabels,availabilityLabels} from './financial-view';
export function AccountImportPanel({accounts,history,userId,canRestore,disabled,onImport}:{accounts:Account[];history:EntityLifecycleRecord[];userId:string;canRestore:boolean;disabled:boolean;onImport:(rows:AccountImportRow[],restoreIds:string[])=>Promise<{created:number;restored:number;skipped:number}>}){
 const [rows,setRows]=useState<AccountImportRow[]>([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[running,setRunning]=useState(false);
 const [restoreIds,setRestoreIds]=useState<string[]>([]);
 const lock=useRef(false),request=useRef(0);
 async function selectFile(e:ChangeEvent<HTMLInputElement>){
  const token=++request.current;setRows([]);setRestoreIds([]);setError('');setNotice('');const file=e.target.files?.[0];if(!file)return;
  try{if(file.size>65536)throw new Error('Arquivo acima de 64 KiB.');const parsed=parseAccountImport(await file.text());if(token===request.current)setRows(parsed);}
  catch(reason){if(token===request.current)setError(reason instanceof Error?reason.message:'Arquivo inválido.');}
 }
 const preview=rows.map(row=>({row,match:classifyAccountImport(row,accounts,history,userId)}));
 async function apply(){
  if(lock.current||disabled||!rows.length)return;lock.current=true;setRunning(true);setError('');setNotice('');
  try{const result=await onImport(rows,restoreIds);setNotice(result.created+' conta(s) criada(s); '+result.restored+' reativada(s); '+result.skipped+' ignorada(s).');setRows([]);setRestoreIds([]);}
  catch(reason){setError(reason instanceof Error?reason.message:'Importação interrompida.');}
  finally{setRunning(false);lock.current=false;}
 }
 return <details className="scope-panel recovery-panel"><summary>Importar contas por JSON</summary><div className="stack-form">
 <p>Adiciona contas sem informar saldo inicial. Você pode optar por reativar contas arquivadas; isso recupera seus dados, saldos e histórico anteriores. Não substitui dados nem conecta bancos.</p>
 <label>Arquivo JSON de contas<input type="file" accept=".json,application/json" disabled={disabled||running} onChange={e=>void selectFile(e)}/></label>
 {rows.length?<><ul>{preview.map(({row,match})=><li key={row.name}><strong>{row.name}</strong> · {accountKindLabels[row.kind]} · {availabilityLabels[row.availability]}{match.status==='active'?' · Ativa (ignorar)':match.status==='ambiguous'?' · Mais de uma arquivada com este nome: resolva manualmente':match.status==='new'?' · Nova':<><p className="form-note">Arquivada · cadastro existente: {accountKindLabels[match.account.kind]}, {availabilityLabels[match.account.availability]}</p><label><input type="checkbox" disabled={!canRestore||disabled||running} checked={restoreIds.includes(match.account.id)} onChange={e=>setRestoreIds(ids=>e.target.checked?[...ids,match.account.id]:ids.filter(id=>id!==match.account.id))}/> Reativar {match.account.name} e manter o saldo e histórico existentes</label></>}</li>)}</ul><button type="button" className="button button--primary" disabled={disabled||running} onClick={()=>void apply()}>{running?'Importando…':'Confirmar importação de contas'}</button></>:null}
 {error?<p role="alert" className="form-error">{error}</p>:null}{notice?<p role="status">{notice}</p>:null}
 </div></details>;
}
