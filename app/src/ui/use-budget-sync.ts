import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {liveQuery} from 'dexie';
import {BudgetStore,budgetConflict,syncBudgets,type BudgetSnapshot} from '../application/budget-sync';
import type {RemoteController} from '../remote/controller';
export interface BudgetSyncView{
 snapshot:BudgetSnapshot|undefined;busy:boolean;online:boolean;error:string;
 enqueue(categoryId:string,month:string,limitCents:string|null):Promise<void>;
 refresh():Promise<void>;acceptRemote(id:string):Promise<void>;
 exportBackup():Promise<string>;previewBackup(json:string):Promise<BudgetSnapshot>;restoreBackup(json:string):Promise<void>;
}
export function useBudgetSync(controller:RemoteController,userId:string,online:boolean,writable:boolean):BudgetSyncView|undefined{
 const port=controller.budgetPort;
 const store=useMemo(()=>port&&userId?new BudgetStore(userId,controller.serverId):undefined,[controller,port,userId]);
 const [snapshot,setSnapshot]=useState<BudgetSnapshot>();
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const running=useRef(false);
 const canView=useCallback(()=>{const s=controller.getSnapshot().session;return s.canView&&s.userId===userId;},[controller,userId]);
 const canRead=useCallback(()=>canView()&&controller.getSnapshot().session.onlineVerified&&navigator.onLine!==false,[controller,canView]);
 const canSend=useCallback(()=>canRead()&&controller.getSnapshot().session.canTransmit,[controller,canRead]);
 const requireView=()=>{if(!store||!canView())throw new Error('Acesso ao orçamento bloqueado.');return store;};
 const refresh=useCallback(async()=>{
  if(!store||!port||running.current||!canRead())return;
  running.current=true;setBusy(true);setError('');
  try{await syncBudgets(store,port,canRead,canSend);}
  catch{setError('Não foi possível confirmar a sincronização de orçamentos. A cópia e as pendências foram preservadas. Atualize para conferir conflitos.');}
  finally{running.current=false;setBusy(false);}
 },[store,port,canRead,canSend]);
 useEffect(()=>{
  setSnapshot(undefined);if(!store)return;
  const sub=liveQuery(()=>store.read()).subscribe({next:setSnapshot,error:()=>setError('Não foi possível ler a cópia de orçamento. Nada foi sobrescrito.')});
  return()=>{sub.unsubscribe();};
 },[store]);
 useEffect(()=>{
  if(!store||!online)return;
  const run=()=>{if(document.visibilityState==='visible')void refresh();};
  run();const timer=window.setInterval(run,60000);
  window.addEventListener('online',run);document.addEventListener('visibilitychange',run);
  return()=>{window.clearInterval(timer);window.removeEventListener('online',run);document.removeEventListener('visibilitychange',run);};
 },[store,online,writable,refresh]);
 if(!store)return undefined;
 return {snapshot,busy,online:online&&navigator.onLine!==false,error,
  enqueue:async(category,month,limit)=>{await requireView().enqueue(category,month,limit);void refresh();},
  refresh,
  acceptRemote:async(id)=>{if(!canRead())throw new Error('Atualize online antes de aceitar uma versão remota.');await requireView().acceptRemote(id);},
  exportBackup:()=>requireView().exportBackup(),
  previewBackup:json=>requireView().previewBackup(json),
  restoreBackup:async(json)=>{await requireView().restoreBackup(json);}
 };
}
export {budgetConflict};
