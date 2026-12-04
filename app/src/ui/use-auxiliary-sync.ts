import {useCallback,useEffect,useRef,useState} from 'react';
import {enableAuxiliarySnapshotSync,resolveAuxiliarySnapshotConflict,syncAuxiliarySnapshot,type AuxiliarySnapshotAdapter,type AuxiliarySnapshotModule,type AuxiliarySnapshotSyncState} from '../application/auxiliary-snapshot';
import type {RemoteController} from '../remote/controller';
export interface AuxiliarySnapshotSyncView extends AuxiliarySnapshotSyncState {
 busy:boolean;online:boolean;writable:boolean;error:string;
 refresh:()=>Promise<void>;enable:()=>Promise<void>;resolve:(choice:'local'|'remote')=>Promise<void>;
}
export function useAuxiliarySnapshotSync<T extends unknown[]>(controller:RemoteController,ownerId:string,serverId:string,module:AuxiliarySnapshotModule,adapter:AuxiliarySnapshotAdapter<T>,eventName:string):AuxiliarySnapshotSyncView|undefined{
 const port=controller.auxiliarySnapshotPort;
 const [state,setState]=useState<AuxiliarySnapshotSyncState>();
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const running=useRef(false),rerun=useRef(false);
 const canRead=useCallback(()=>{const s=controller.getSnapshot().session;return s.userId===ownerId&&s.canView&&s.onlineVerified&&navigator.onLine!==false;},[controller,ownerId]);
 const canSend=useCallback(()=>canRead()&&controller.getSnapshot().session.canTransmit,[controller,canRead]);
 const refresh=useCallback(async()=>{
  if(!port||!canRead())return;
  if(running.current){rerun.current=true;return;}
  running.current=true;setBusy(true);setError('');
  const work=()=>syncAuxiliarySnapshot({storage:localStorage,ownerId,serverId,module,adapter,port,canRead,canSend});
  try{
   const result=typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('atlas-auxiliary:'+serverId+':'+ownerId+':'+module,work):await work();
   setState(result);
  }catch{setError('Não foi possível confirmar a sincronização. Os dados locais foram preservados; confira a conexão e tente novamente.');}
  finally{running.current=false;setBusy(false);if(rerun.current){rerun.current=false;void refresh();}}
 },[port,canRead,canSend,ownerId,serverId,module,adapter]);
 useEffect(()=>{
  setState(undefined);setError('');
  if(!port)return;
  let active=true;
  const trigger=()=>{if(active&&document.visibilityState==='visible'&&navigator.onLine!==false)void refresh();};
  trigger();const timer=window.setInterval(trigger,60_000);
  window.addEventListener('online',trigger);window.addEventListener('storage',trigger);window.addEventListener(eventName,trigger);document.addEventListener('visibilitychange',trigger);
  return()=>{active=false;window.clearInterval(timer);window.removeEventListener('online',trigger);window.removeEventListener('storage',trigger);window.removeEventListener(eventName,trigger);document.removeEventListener('visibilitychange',trigger);};
 },[port,refresh,eventName]);
 const enable=useCallback(async()=>{
  if(!port)throw new Error('Sincronização não disponível neste servidor.');
  const result=enableAuxiliarySnapshotSync({storage:localStorage,ownerId,serverId,module,adapter,port,canRead,canSend});
  setState(result);await refresh();
 },[port,ownerId,serverId,module,adapter,canRead,canSend,refresh]);
 const resolve=useCallback(async(choice:'local'|'remote')=>{
  if(!port)throw new Error('Sincronização não disponível neste servidor.');
  const result=await resolveAuxiliarySnapshotConflict({storage:localStorage,ownerId,serverId,module,adapter,port,canRead,canSend,choice});
  setState(result);window.dispatchEvent(new Event(eventName));await refresh();
 },[port,ownerId,serverId,module,adapter,canRead,canSend,eventName,refresh]);
 if(!port)return undefined;
 return {...(state??{enabled:false,revision:'0',pending:false,conflict:false}),busy,online:canRead(),writable:canSend(),error,refresh,enable,resolve};
}
