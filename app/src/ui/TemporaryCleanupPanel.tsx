import {useRef,useState} from 'react';
import {reverseEventCommand,type CommandContext,type LocalCommand} from '../application';
import type {LocalFinancialState} from '../domain';
import {cleanupPlan,type CleanupProtection} from './temporary-cleanup';
type Props={owner:string;context:CommandContext;readState:()=>Promise<LocalFinancialState>;readProtection:()=>Promise<CleanupProtection>;execute:(command:LocalCommand)=>Promise<void>;archive:(kind:'account'|'category',id:string)=>Promise<void>;exportJson:()=>Promise<string>;disabled:boolean};
type Preview=ReturnType<typeof cleanupPlan>;
const ids=(v:string[])=>[...v].sort().join(',');
export function TemporaryCleanupPanel({owner,context,readState,readProtection,execute,archive,exportJson,disabled}:Props){
 const [preview,setPreview]=useState<Preview|null>(null),[categories,setCategories]=useState(false),[accounts,setAccounts]=useState(false),[confirm,setConfirm]=useState(''),[backup,setBackup]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const lock=useRef(false);
 async function run(fn:()=>Promise<void>){if(lock.current||disabled)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Não foi possível concluir.');}finally{lock.current=false;setBusy(false);}}
 async function current(){return cleanupPlan(await readState(),owner,await readProtection());}
 async function prepare(){await run(async()=>{setPreview(null);setBackup(false);setConfirm('');setNotice('');const p=await current();setPreview(p);});}
 async function download(){await run(async()=>{const raw=await exportJson();const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='atlas-antes-limpeza-'+context.today()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);setBackup(true);setNotice('Backup validado gerado. Confira o arquivo nos downloads antes de confirmar.');});}
 async function apply(){if(!preview||!backup||confirm!=='LIMPAR'||disabled||busy)return;await run(async()=>{
  const p=await current();
  if(ids(p.manual)!==ids(preview.manual)||(categories&&ids(p.categories)!==ids(preview.categories))||(accounts&&ids(p.accounts)!==ids(preview.accounts)))throw new Error('A base mudou. Gere uma nova prévia e backup.');
  let m=0,c=0,a=0;
  try{
   for(const id of preview.manual){const state=await readState();const safe=cleanupPlan(state,owner,await readProtection());if(!safe.manual.includes(id))throw new Error('Uma movimentação mudou ou foi vinculada ao banco. Gere nova prévia.');await execute(reverseEventCommand(state,id,context));m++;}
   if(categories)for(const id of preview.categories){if(!(await current()).categories.includes(id))throw new Error('Uma categoria tornou-se protegida. Gere nova prévia.');await archive('category',id);c++;}
   if(accounts)for(const id of preview.accounts){if(!(await current()).accounts.includes(id))throw new Error('Uma conta tornou-se protegida. Gere nova prévia.');await archive('account',id);a++;}
   setNotice(m+' movimentações estornadas/canceladas, '+c+' categorias e '+a+' contas arquivadas. Confira a sincronização.');
  }catch(e){throw new Error('Processo interrompido após '+m+' movimentações, '+c+' categorias e '+a+' contas. '+(e instanceof Error?e.message:'Falha inesperada.'));}
  finally{setPreview(null);setBackup(false);setConfirm('');}
 });}
 return <details className="data-action" aria-label="Limpeza temporária"><summary><strong>Limpeza temporária</strong></summary><div className="data-action-body">
 <p>Limpe lançamentos manuais ativos por estorno ou cancelamento, sem apagar extratos bancários, saldos iniciais, vínculos e histórico. Opcionalmente arquive categorias sem vínculos protegidos e contas de teste vazias. O planejamento permanece intacto.</p>
 <button type="button" className="button button--secondary" disabled={disabled||busy} onClick={()=>void prepare()}>Conferir limpeza</button>
 {preview?<><p role="status">{preview.manual.length} movimentações manuais elegíveis · {preview.protectedGroups} grupos protegidos. {preview.blockedManual} lançamentos não elegíveis por liquidação incompleta.</p>
 <label><input type="checkbox" checked={categories} disabled={busy} onChange={e=>{setCategories(e.target.checked);setConfirm('');}}/> Arquivar {preview.categories.length} categorias elegíveis (inclusive categorias cadastradas; revise seu planejamento depois).</label>
 <label><input type="checkbox" checked={accounts} disabled={busy} onChange={e=>{setAccounts(e.target.checked);setConfirm('');}}/> Arquivar {preview.accounts.length} contas de teste vazias.</label>
 <details><summary>Ver registros incluídos na prévia</summary>
 <p>Movimentações manuais:</p><ul>{preview.manualLabels.map((name,i)=><li key={preview.manual[i]}>{name}</li>)}</ul>
 {categories?<><p>Categorias:</p><ul>{preview.categoryLabels.map((name,i)=><li key={preview.categories[i]}>{name}</li>)}</ul></>:null}
 {accounts?<><p>Contas de teste vazias:</p><ul>{preview.accountLabels.map((name,i)=><li key={preview.accounts[i]}>{name}</li>)}</ul></>:null}
 </details>
 <button type="button" className="button button--secondary" disabled={disabled||busy} onClick={()=>void download()}>Baixar backup antes da limpeza</button>
 <label>Digite LIMPAR para confirmar<input value={confirm} disabled={!backup||busy||disabled} onChange={e=>setConfirm(e.target.value)}/></label>
 <button type="button" className="button button--danger" disabled={disabled||busy||!backup||confirm!=='LIMPAR'||(!preview.manual.length&&!(categories&&preview.categories.length)&&!(accounts&&preview.accounts.length))} onClick={()=>void apply()}>Executar limpeza confirmada</button></>:null}
 {notice?<p role="status">{notice}</p>:null}{error?<p role="alert">{error}</p>:null}
 </div></details>;
}
