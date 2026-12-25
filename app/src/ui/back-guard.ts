/* Botão voltar do Android: com uma lista, calendário ou janela aberta, fecha o que está por cima
   em vez de sair do aplicativo (mesmo comportamento do Nexo Listas). */
const layers='.nexo-select-popup, .nexo-date-popover, dialog[open]';
export function closeTopLayer(root:Document=document):boolean{
 const popup=root.querySelector<HTMLElement>('.nexo-select-popup, .nexo-date-popover');
 if(popup){popup.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));return true;}
 const open=[...root.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1);
 if(!open)return false;
 open.dispatchEvent(new Event('cancel',{cancelable:true}));return true;
}
export function installBackGuard(win:Window=window){
 const state={nexoLayer:true};let armed=false,leaving=false;
 /* uma entrada no histórico por camada aberta; o navegador só a aceita depois de um toque */
 const arm=()=>{
  if(leaving)return;
  const open=Boolean(win.document.querySelector(layers));
  if(open&&!armed){win.history.pushState(state,'');armed=true;}
  /* fechou pelo próprio botão: retira a entrada para o próximo "voltar" não se perder */
  else if(!open&&armed){armed=false;if(win.history.state?.nexoLayer){leaving=true;win.history.back();}}
 };
 const observer=new MutationObserver(arm);
 observer.observe(win.document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
 const back=()=>{if(leaving){leaving=false;arm();return;}if(!armed)return;armed=false;closeTopLayer(win.document);win.setTimeout(arm,60);};
 win.addEventListener('popstate',back);
 return ()=>{observer.disconnect();win.removeEventListener('popstate',back);};
}
