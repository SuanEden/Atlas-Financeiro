import {useEffect,useRef,useState} from 'react';
import {encryptPackage,decryptPackage,MAX_ENCRYPTED_PACKAGE_BYTES} from '../application/encrypted-package';
import {RESET_CONFIRMATION,resetBackupPasswordError,validateResetBackup,type ResetIntentEvidence,type ResetIntentStatus} from './factory-reset-intent';
import type {RemoteController} from './controller';
export function FactoryResetPanel({controller,owner,disabled,budget}:{controller:RemoteController;owner:string;disabled:boolean;budget?:()=>Promise<string>}){
 const [status,setStatus]=useState<ResetIntentStatus|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [password,setPassword]=useState(''),[repeat,setRepeat]=useState(''),[unlock,setUnlock]=useState(''),[file,setFile]=useState<File|null>(null);
 const [prepared,setPrepared]=useState<ResetIntentEvidence|null>(null),[verified,setVerified]=useState(false),[ack,setAck]=useState(false),[confirmation,setConfirmation]=useState('');
 const [showPasswords,setShowPasswords]=useState(false);
 const lock=useRef(false);
 async function run(work:()=>Promise<void>){if(lock.current||disabled)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await work();}catch(e){setError(e instanceof Error?e.message:'Não foi possível concluir.');}finally{lock.current=false;setBusy(false);}}
 useEffect(()=>{let active=true;if(!disabled)void controller.readResetIntent().then(s=>{if(active)setStatus(s);}).catch(()=>{if(active){setStatus(null);setError('Não foi possível consultar a restauração. Use Conferir situação da restauração para tentar novamente.');}});return()=>{active=false;};},[controller,owner,disabled]);
 function download(raw:string){const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='nexo-backup-restauracao-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 const unavailable=disabled||busy;
 const passwordError=resetBackupPasswordError(password,repeat);
 const step=verified?3:prepared?2:1;
 return <section className="bank-import-match-review" aria-label="Restauração de fábrica">
 <h3>Segurança e recuperação</h3>
 <p className="warning-copy">A restauração integral excluirá dados financeiros e conexões bancárias quando executada. Seu Google será preservado. Nesta versão, somente a solicitação pode ser registrada; nenhuma exclusão é iniciada por este formulário.</p>
 <p role="status"><strong>{disabled?'Aguardando sessão Google autorizada.':busy?'Conferindo dados…':status?.request?'Solicitação pendente':status?'Serviço disponível · Etapa '+step+' de 3':'Conferência do serviço necessária'}</strong></p>
 <button type="button" className="button button--secondary" disabled={unavailable} onClick={()=>void run(async()=>{setStatus(await controller.readResetIntent());setNotice('Situação consultada com sucesso.');})}>Conferir situação da restauração</button>
 {status?.request?<div><p role="status">Solicitação registrada · aguardando análise administrativa.</p><p>Protocolo: <code>{status.request.requestId}</code></p><p>Revisão financeira: {status.request.revision}</p><button type="button" className="button button--secondary" disabled={unavailable} onClick={()=>void run(async()=>{if(!window.confirm('Cancelar somente a solicitação pendente?'))return;setStatus(await controller.cancelResetIntent(status.request!.requestId));setPrepared(null);setVerified(false);setAck(false);setConfirmation('');setNotice('Solicitação cancelada. Nenhum dado financeiro foi alterado.');})}>Cancelar solicitação</button></div>:<>
 <h4>1. Gerar backup protegido {prepared?'✓':''}</h4>
 <p>Faça um backup criptografado e guarde-o fora deste dispositivo. Confira também os dados de outros dispositivos; o pacote não é uma cópia global simultânea.</p>
 <label>Senha do backup de restauração<input type={showPasswords?"text":"password"} autoComplete="new-password" minLength={12} maxLength={256} value={password} disabled={unavailable} onChange={e=>setPassword(e.target.value)}/></label>
 <label>Confirmar senha do backup de restauração<input type={showPasswords?"text":"password"} autoComplete="new-password" minLength={12} maxLength={256} value={repeat} disabled={unavailable} onChange={e=>setRepeat(e.target.value)}/></label>
 <label className="bank-import-consent"><input type="checkbox" checked={showPasswords} disabled={unavailable} onChange={e=>setShowPasswords(e.target.checked)}/> Mostrar senhas digitadas</label>
 <p className="form-note" role="status">{passwordError??'Senhas conferidas. Você pode gerar o backup.'}</p>
 <button type="button" className="button button--primary" disabled={unavailable||passwordError!==null} onClick={()=>void run(async()=>{setPrepared(null);setVerified(false);setAck(false);setConfirmation('');setFile(null);try{const current=await controller.readResetIntent();setStatus(current);if(current.request)throw new Error('Já existe uma solicitação pendente. Confira a situação.');const result=await controller.prepareResetBackup(budget);download(await encryptPackage(result.raw,password,owner,controller.serverId));setPrepared({...result.evidence,requestId:crypto.randomUUID()});setNotice('Backup solicitado. Selecione o arquivo baixado para comprovar a cópia.');}finally{setPassword('');setRepeat('');setShowPasswords(false);}})}>Gerar backup protegido</button>
 <h4>2. Conferir backup {verified?'✓':''}</h4>
 <p>{prepared?'Abra a cópia que acabou de baixar para conferir a senha, a integridade e a revisão.':'Bloqueado: conclua a etapa 1 para escolher o arquivo.'}</p>
 <label>Arquivo de backup da restauração<input type="file" accept=".json,application/json" disabled={unavailable||!prepared} onChange={e=>{setFile(e.target.files?.[0]??null);setVerified(false);setAck(false);setConfirmation('');}}/></label>
 <label>Senha para conferir a cópia<input type="password" autoComplete="off" maxLength={256} value={unlock} disabled={unavailable||!prepared} onChange={e=>setUnlock(e.target.value)}/></label>
 <button type="button" className="button button--primary" disabled={unavailable||!prepared||!file||unlock.length<12} onClick={()=>void run(async()=>{setVerified(false);setAck(false);setConfirmation('');try{if(file!.size>MAX_ENCRYPTED_PACKAGE_BYTES)throw new Error('Arquivo excede o limite.');const raw=await decryptPackage(await file!.text(),unlock,owner,controller.serverId);const e=await validateResetBackup(raw,owner,controller.serverId);if(e.backupDigest!==prepared!.backupDigest||e.revision!==prepared!.revision)throw new Error('Selecione exatamente a cópia gerada nesta sessão.');setVerified(true);setNotice('Cópia conferida. Nenhum registro foi alterado.');}finally{setUnlock('');}})}>Conferir backup</button>
 <h4>3. Confirmar restauração</h4>
 <p>{!verified?'Bloqueado: confira o arquivo de backup na etapa 2.':!ack?'Marque a declaração abaixo para liberar o campo de confirmação.':'Digite RESTAURAR NEXO BANK para registrar a solicitação.'} A exclusão permanece desabilitada.</p>
 <label className="bank-import-consent"><input type="checkbox" checked={ack} disabled={unavailable||!verified} onChange={e=>setAck(e.target.checked)}/> Guardei a cópia fora do aparelho e compreendo que a execução definitiva será irreversível.</label>
 <label>Digite RESTAURAR NEXO BANK<input value={confirmation} maxLength={40} disabled={unavailable||!verified||!ack} onChange={e=>setConfirmation(e.target.value)}/></label>
 <button type="button" className="button button--primary" disabled={unavailable||!status||!prepared||!verified||!ack||confirmation!==RESET_CONFIRMATION} onClick={()=>void run(async()=>{const result=await controller.requestResetIntent(prepared!,confirmation);if(result.request?.requestId!==prepared!.requestId)throw new Error('Protocolo não confirmado. Confira a situação antes de repetir.');setStatus(result);setPrepared(null);setFile(null);setVerified(false);setAck(false);setConfirmation('');setNotice('Solicitação registrada. A exclusão não foi executada.');})}>Registrar solicitação de restauração</button></>}
 {!status&&!disabled?<p className="form-note">Confirme a disponibilidade do serviço antes de gerar a cópia.</p>:null}
 {notice?<p role="status">{notice}</p>:null}{error?<p role="alert" className="form-error">{error}</p>:null}
 </section>;
}
