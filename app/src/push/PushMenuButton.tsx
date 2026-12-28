import {Bell,ChevronRight} from 'lucide-react';
import {useEffect,useState} from 'react';
import {disablePush,enablePush,pushIsOn,pushPublicKey,pushSupported,refreshPush,type PushPort} from './reminders';

/** Botão de "Mais"; também atualiza as datas no servidor quando elas mudam. */
export function usePush(port:PushPort|undefined,dates:string[],notify:(message:string)=>void){
  const available=!!port&&!!pushPublicKey()&&pushSupported();
  const [on,setOn]=useState(false),[busy,setBusy]=useState(false),key=dates.join();
  useEffect(()=>{if(available)void pushIsOn().then(setOn);},[available]);
  useEffect(()=>{if(available&&on)void refreshPush(port!,key?key.split(','):[]).catch(()=>{/* tenta de novo na próxima abertura */});},[available,on,key,port]);
  if(!available)return null;
  async function toggle(){
    setBusy(true);
    try{
      if(on)await disablePush(port!);else await enablePush(port!,dates);
      setOn(!on);notify(on?'Avisos desligados neste aparelho.':'Avisos ligados: na véspera e no dia do vencimento.');
    }catch(error){notify(error instanceof Error&&error.message.startsWith('O')?error.message:'Não foi possível mudar os avisos agora.');}
    finally{setBusy(false);}
  }
  return <button type="button" aria-pressed={on} disabled={busy} onClick={()=>void toggle()}><span className="more-menu-icon"><Bell size={20}/></span><span><strong>Avisos de vencimento</strong><small>{on?'Ligados · toque para desligar':'Desligados · toque para ligar'}</small></span><ChevronRight size={20}/></button>;
}
