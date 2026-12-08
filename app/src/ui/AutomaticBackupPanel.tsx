import {useEffect,useRef,useState} from 'react';
import {collectBackupPackage} from '../application/complete-backup';
import {EncryptedBackupVault,type EncryptedCopy} from '../application/encrypted-backup-vault';
type Props={owner:string;server:string;finance:()=>Promise<string>;budget?:()=>Promise<string>;visible:boolean;disabled:boolean};
export function AutomaticBackupPanel(props:Props){
 const {owner,server,visible,disabled}=props;
 const latest=useRef(props);latest.current=props;
 const secret=useRef<{password:string}|null>(null),working=useRef(false),mounted=useRef(false);
 const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[password,setPassword]=useState(''),[confirmation,setConfirmation]=useState(''),[consent,setConsent]=useState(false);
 const [copies,setCopies]=useState<EncryptedCopy[]>([]),[message,setMessage]=useState(''),[error,setError]=useState('');
 async function list(){
  const vault=new EncryptedBackupVault(owner,server);
  try{const rows=await vault.list();if(mounted.current)setCopies(rows);}catch{if(mounted.current)setError('Não foi possível consultar as cópias locais.');}finally{vault.close();}
 }
 async function tick(force=false){
  const auth=secret.current;
  const canCommit=()=>mounted.current&&secret.current===auth&&auth!==null&&!latest.current.disabled&&document.visibilityState==='visible';
  if(!canCommit()||!auth||working.current)return;
  working.current=true;setBusy(true);setError('');
  const vault=new EncryptedBackupVault(owner,server);
  try{
   const work=()=>vault.save(()=>collectBackupPackage(localStorage,owner,server,latest.current.finance,latest.current.budget),auth.password,canCommit,force);
   if(!navigator.locks)throw new Error('Coordenação indisponível');
   const row=await navigator.locks.request('atlas-encrypted-backup:'+server+':'+owner,work);
   if(row&&mounted.current&&secret.current===auth){setMessage('Cópia automática criptografada e conferida.');setCopies(await vault.list());}
  }catch{if(mounted.current&&secret.current===auth)setError('Cópia automática não concluída. As cópias anteriores foram preservadas. Confira o espaço, navegador e integridade dos módulos.');}
  finally{vault.close();working.current=false;if(mounted.current)setBusy(false);}
 }
 useEffect(()=>{
  mounted.current=true;
  const run=()=>void tick();const timer=window.setInterval(run,60_000);document.addEventListener('visibilitychange',run);
  return()=>{mounted.current=false;secret.current=null;window.clearInterval(timer);document.removeEventListener('visibilitychange',run);};
 },[owner,server]);
 useEffect(()=>{if(visible)void list();},[visible,owner,server]);
 function start(){
  if(disabled||busy||enabled||!consent||password.length<12||password.length>256||password!==confirmation)return;
  secret.current={password};setPassword('');setConfirmation('');setConsent(false);setEnabled(true);setMessage('Backup automático autorizado nesta sessão.');void tick(true);
 }
 function stop(){secret.current=null;setEnabled(false);setPassword('');setConfirmation('');setConsent(false);setMessage('Backup automático pausado. Cópias existentes preservadas.');}
 async function download(id:string){
  const vault=new EncryptedBackupVault(owner,server);
  try{
   const data=await vault.read(id);if(!mounted.current||latest.current.disabled)return;
   const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='atlas-backup-automatico-'+id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch{if(mounted.current)setError('Não foi possível baixar a cópia protegida.');}finally{vault.close();}
 }
 return <section className="automatic-backup-container" style={visible?undefined:{display:'none'}} aria-label="Cópias automáticas criptografadas"><section className="cloud-hub-section"><details className="budget-backup"><summary>Backup automático criptografado</summary>
 <p className="form-note">Cria uma cópia protegida a cada 24 horas enquanto o NEXO Bank está aberto, visível e sem operações em andamento. A primeira cópia é imediata. A senha fica somente na memória desta sessão; ao recarregar ou sair, é necessário autorizar novamente. Não há envio à nuvem. As três cópias mais recentes são mantidas neste navegador, e a mais antiga é substituída somente após nova cópia validada. Baixe uma cópia externa: limpar dados do navegador pode excluir todas.</p>
 <p role="status">{enabled?'Ativo nesta sessão':'Desativado nesta sessão'}</p>
 {!enabled?<><label>Senha das cópias automáticas<input type="password" value={password} autoComplete="new-password" maxLength={256} disabled={disabled||busy} onChange={e=>setPassword(e.target.value)}/></label>
 <label>Confirmar senha das cópias automáticas<input type="password" value={confirmation} autoComplete="new-password" maxLength={256} disabled={disabled||busy} onChange={e=>setConfirmation(e.target.value)}/></label>
 <label className="bank-import-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={disabled||busy}/> Autorizo armazenar até três cópias criptografadas e substituir as mais antigas. Guardei a senha em local seguro.</label>
 <button type="button" className="button button--secondary" disabled={disabled||busy||!consent||password.length<12||password!==confirmation} onClick={start}>Ativar backup automático nesta sessão</button></>:<div className="auxiliary-sync-actions"><button type="button" className="button button--secondary" disabled={disabled||busy} onClick={()=>void tick(true)}>Criar cópia protegida agora</button><button type="button" className="button button--secondary" onClick={stop}>Pausar backup automático</button></div>}
 {busy?<p role="status">Preparando e conferindo cópia…</p>:null}{message?<p role="status">{message}</p>:null}{error?<p role="alert">{error}</p>:null}
 <h3>Cópias salvas neste dispositivo</h3>{copies.length===0?<p>Nenhuma cópia automática armazenada.</p>:copies.map(copy=><div className="obligation-row" key={copy.id}><span>{new Date(copy.createdAt).toLocaleString('pt-BR')}</span><button type="button" className="button button--secondary" disabled={disabled||busy} onClick={()=>void download(copy.id)}>Baixar cópia automática</button></div>)}
 <p className="form-note">Para conferir ou recuperar, use a opção de abrir pacote criptografado na Central de dados. A cópia não substitui a base ativa.</p></details></section></section>;
}
