/* Avisos de vencimento com o app fechado: este aparelho entrega só o endereço de envio e as datas. */
export interface PushPort{save(endpoint:string,dates:string[]):Promise<void>;remove(endpoint:string):Promise<void>}

/** sem chave pública no build, o recurso fica escondido */
export const pushPublicKey=()=>String(import.meta.env.VITE_ATLAS_PUSH_PUBLIC_KEY??'').trim();
export const pushSupported=()=>'serviceWorker' in navigator&&'PushManager' in globalThis&&'Notification' in globalThis;
const keyBytes=(text:string)=>Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const current=async()=>(await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())??null;

export const pushIsOn=async()=>pushSupported()&&Notification.permission==='granted'&&!!(await current());

export async function enablePush(port:PushPort,dates:string[]){
  if(await Notification.requestPermission()!=='granted')throw new Error('O Android não liberou os avisos. Libere as notificações do NEXO Bank nas configurações.');
  const registration=await navigator.serviceWorker.getRegistration();
  if(!registration)throw new Error('Os avisos só funcionam no app publicado.');
  const subscription=await registration.pushManager.getSubscription()??await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(pushPublicKey())});
  try{await port.save(subscription.endpoint,dates);}catch(error){await subscription.unsubscribe();throw error;}
}
export async function disablePush(port:PushPort){
  const subscription=await current();
  if(!subscription)return;
  await subscription.unsubscribe();
  await port.remove(subscription.endpoint).catch(()=>{/* o servidor apaga quando o envio responder 410 */});
}
export async function refreshPush(port:PushPort,dates:string[]){
  if(!await pushIsOn())return;
  await port.save((await current())!.endpoint,dates);
}
