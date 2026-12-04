import type {AuxiliarySnapshotSyncView} from './use-auxiliary-sync';
export function AuxiliarySyncControls({sync,label,description}:{sync:AuxiliarySnapshotSyncView;label:string;description:string}){
 const status=sync.error?'Não foi possível verificar a versão da nuvem. Os dados locais permanecem preservados.':sync.conflict?'Conflito entre dispositivos. Nenhuma versão foi sobrescrita.':sync.busy?'Conferindo a nuvem…':!sync.online?'Offline. Os dados locais continuam disponíveis.':sync.pending?(sync.enabled?(sync.writable?'Alterações aguardando sincronização.':'Alterações locais aguardam liberação de escrita no servidor.'):'Dados locais ainda não enviados. A sincronização está desativada.'):'Sincronizado · revisão '+sync.revision;
 return <section className="auxiliary-sync-controls" aria-label={label}>
  <div className="auxiliary-sync-copy"><strong>{label}</strong><p role="status">{status}</p><small>{description}</small>{sync.error?<p role="alert" className="warning-copy">{sync.error}</p>:null}</div>
  <div className="auxiliary-sync-actions">
   <button type="button" className="button button--secondary" disabled={!sync.online||sync.busy} onClick={()=>void sync.refresh()}>Atualizar</button>
   {!sync.enabled&&sync.writable&&!sync.conflict&&!sync.error?<button type="button" className="button button--secondary" disabled={sync.busy} onClick={()=>{if(window.confirm('Autorizar o envio destes registros deste dispositivo para a nuvem?'))void sync.enable();}}>Ativar sincronização</button>:null}
   {sync.conflict?<><button type="button" className="button button--secondary" disabled={!sync.online||sync.busy} onClick={()=>{if(window.confirm('Substituir os registros deste dispositivo pela versão atual da nuvem?'))void sync.resolve('remote');}}>Usar versão da nuvem</button><button type="button" className="button button--secondary" disabled={!sync.writable||sync.busy} onClick={()=>{if(window.confirm('Manter os registros deste dispositivo e publicar esta versão como uma nova revisão da nuvem?'))void sync.resolve('local');}}>Manter este dispositivo</button></>:null}
  </div>
 </section>;
}
