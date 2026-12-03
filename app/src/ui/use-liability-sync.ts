import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {liveQuery} from 'dexie';
import {LiabilityStore,type LiabilitySyncState} from '../application/liability-store';
import {syncLiabilities} from '../application/liability-sync';
import type {RemoteController} from '../remote/controller';
export interface LiabilitySyncView{state:LiabilitySyncState|undefined;busy:boolean;online:boolean;writable:boolean;error:string;refresh():Promise<void>;enable():Promise<void>}
export function useLiabilitySync(controller:RemoteController,userId:string,online:boolean,writable:boolean):LiabilitySyncView|undefined{
 const port=controller.liabilityPort;
 const store=useMemo(()=>port&&userId?new LiabilityStore(userId,controller.serverId):undefined,[controller,port,userId]);
 const [state,setState]=useState<LiabilitySyncState>();const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const running=useRef(false);
 const canRead=useCallback(()=>{const s=controller.getSnapshot().session;return s.canView&&s.userId===userId&&s.onlineVerified&&navigator.onLine!==false;},[controller,userId]);
 const canSend=useCallback(()=>canRead()&&controller.getSnapshot().session.canTransmit,[controller,canRead]);
 const refresh=useCallback(async()=>{
  if(!store||!port||!canRead()||running.current)return;
  running.current=true;setBusy(true);setError('');
  try{
   // Serialise concurrent tabs of this device where Web Locks is supported.
   const run=()=>syncLiabilities(store,port,canRead,canSend);
   if(navigator.locks)await navigator.locks.request('atlas-liabilities:'+store.scope,run);else await run();
  }catch{setError('Não foi possível confirmar a sincronização dos compromissos. Os registros locais foram preservados. Atualize para conferir a nuvem.');}
  finally{running.current=false;setBusy(false);}
 },[store,port,canRead,canSend]);
 useEffect(()=>{setState(undefined);if(!store)return;const sub=liveQuery(()=>store.syncState()).subscribe({next:setState,error:()=>setError('Não foi possível ler o histórico local dos compromissos.')});return()=>{sub.unsubscribe();};},[store]);
 useEffect(()=>{if(!store||!online)return;const run=()=>{if(document.visibilityState==='visible')void refresh();};run();const timer=window.setInterval(run,60000);window.addEventListener('online',run);document.addEventListener('visibilitychange',run);return()=>{window.clearInterval(timer);window.removeEventListener('online',run);document.removeEventListener('visibilitychange',run);};},[store,online,writable,refresh]);
 useEffect(()=>{if(state?.enabled&&state.count>state.confirmed&&!state.conflict&&writable&&online)void refresh();},[state?.count,state?.confirmed,state?.enabled,state?.conflict,writable,online,refresh]);
 if(!store)return undefined;
 return {state,busy,online:online&&navigator.onLine!==false,writable,error,refresh,enable:async()=>{if(!canSend())throw new Error('O envio exige uma sessão online autorizada.');await store.enableSync();await refresh();}};
}
