import {useState} from 'react';
import type {LiabilitySyncView} from './use-liability-sync';
export function LiabilitySyncPanel({sync}:{sync:LiabilitySyncView}){
 const [error,setError]=useState('');
 const s=sync.state;
 const status=!s?'Conferindo histórico local':s.conflict?'Históricos divergentes':!s.enabled&&s.count>0?'Aguardando autorização de envio':sync.busy?'Conferindo nuvem':!sync.online?'Cópia local · offline':s.count>s.confirmed?'Aguardando sincronização':!s.enabled?'Aguardando primeira consulta':'Compromissos sincronizados';
 async function enable(){setError('');if(!window.confirm('Autoriza enviar os registros de dívidas, cartões e metas deste dispositivo para a nuvem da sua conta? Históricos divergentes não serão sobrescritos.'))return;try{await sync.enable();}catch(e){setError(e instanceof Error?e.message:'Não foi possível autorizar o envio.');}}
 return <section className="liability-sync-panel" aria-label="Sincronização de compromissos"><div className="liability-toolbar"><div><strong>{status}</strong><p className="form-note">{s?s.confirmed+' registros confirmados · '+Math.max(0,s.count-s.confirmed)+' registros locais não confirmados':'Dívidas, cartões, acordos e metas'}</p></div><button type="button" className="button button--secondary" disabled={sync.busy||!sync.online} onClick={()=>void sync.refresh()}>Sincronizar compromissos</button></div>
 {s?.conflict?<p role="alert" className="warning-copy">A nuvem tem {s.remoteCount} registros e este dispositivo tem {s.count}. As duas cópias permanecem preservadas; nenhuma será substituída automaticamente. Exporte os compromissos na Central de dados antes de resolver a divergência.</p>:null}
 {s&&!s.enabled&&s.count>0&&!s.conflict?<button type="button" className="button button--primary" disabled={sync.busy||!sync.online||!sync.writable} onClick={()=>void enable()}>Autorizar sincronização dos cadastros existentes</button>:null}
 {sync.error||error?<p role="alert" className="form-error">{error||sync.error}</p>:null}</section>;
}
