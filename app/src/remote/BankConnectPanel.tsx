import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Plus} from 'lucide-react';
import type {BankConnectSession} from '../auth/supabase-adapter';
type ConnectOptions={connectToken:string;includeSandbox:boolean;connectorIds:number[];products:string[];language:string;onSuccess:(value:{item?:{id?:string}})=>void;onError:()=>void;onClose:()=>void};
type Widget={init():void;destroy?:()=>void};
type Constructor=new(options:ConnectOptions)=>Widget;
let sdk:Promise<Constructor>|undefined;
function loadWidget():Promise<Constructor>{
 const w=window as Window&{PluggyConnect?:Constructor};
 if(w.PluggyConnect)return Promise.resolve(w.PluggyConnect);
 if(!sdk)sdk=new Promise<Constructor>((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='https://cdn.pluggy.ai/pluggy-connect/v2.8.2/pluggy-connect.js';
  script.async=true;script.referrerPolicy='no-referrer';
  const timeout=window.setTimeout(()=>{script.remove();reject(new Error('O carregamento da Pluggy demorou demais.'));},20000);
  script.onload=()=>{clearTimeout(timeout);if(w.PluggyConnect)resolve(w.PluggyConnect);else{script.remove();reject(new Error('Widget da Pluggy indisponível.'));}};
  script.onerror=()=>{clearTimeout(timeout);script.remove();reject(new Error('Não foi possível carregar o widget oficial.'));};
  document.head.appendChild(script);
 }).catch(error=>{sdk=undefined;throw error;});
 return sdk;
}
export function BankConnectPanel({online,controller,onConnected,phone}:{phone?:(connect:ReactNode,care:ReactNode)=>ReactNode;online:boolean;controller:{linkExistingBank?():Promise<void>;beginBankConnect():Promise<BankConnectSession>;completeBankConnect(attemptId:string,itemId:string):Promise<void>};onConnected:()=>void}){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState(''),[pending,setPending]=useState<{attemptId:string;itemId:string}|null>(null);
 const lock=useRef(false),live=useRef(false),widget=useRef<Widget|null>(null),run=useRef(0);
 useEffect(()=>{live.current=true;return()=>{live.current=false;widget.current?.destroy?.();widget.current=null;};},[]);
 async function confirm(pair:{attemptId:string;itemId:string}){
  setBusy(true);setError('');lock.current=true;
  try{await controller.completeBankConnect(pair.attemptId,pair.itemId);if(live.current){setPending(null);setNotice('Banco conectado. Escolha a conta e confira as movimentações antes de importar.');onConnected();}}
  catch(e){if(live.current){setPending(pair);setError(e instanceof Error?e.message:'Não foi possível confirmar o vínculo.');}}
  finally{lock.current=false;if(live.current)setBusy(false);}
 }
 async function linkExisting(){
  if(!online||lock.current||pending||!controller.linkExistingBank)return;
  if(!window.confirm('Vincular ao NEXO Bank a conexão já autorizada no Dashboard da Pluggy? Nenhum novo consentimento, pagamento ou lançamento será criado.'))return;
  lock.current=true;setBusy(true);setError('');setNotice('');
  try{await controller.linkExistingBank();if(live.current){setNotice('Conexão existente vinculada. Confira as contas antes de importar.');onConnected();}}
  catch(e){if(live.current)setError(e instanceof Error?e.message:'Não foi possível confirmar a conexão existente.');}
  finally{lock.current=false;if(live.current)setBusy(false);}
 }
 async function start(){
  if(!online||lock.current||pending)return;
  if(!window.confirm('Conectar um novo banco via Pluggy? Para uso pessoal, autorize seus bancos no Meu Pluggy e selecione MeuPluggy. Você autorizará a leitura de contas, cartões e transações. Nenhum pagamento ou lançamento no NEXO Bank será criado por esta ação.'))return;
  lock.current=true;setBusy(true);setError('');setNotice('');const epoch=++run.current;
  try{
   const Widget=await loadWidget();
   if(!live.current)return;
   const session=await controller.beginBankConnect();
   if(!live.current)return;
   let completing=false;
   const end=()=>{if(completing||run.current!==epoch)return;run.current++;lock.current=false;if(live.current)setBusy(false);};
   widget.current=new Widget({connectToken:session.connectToken,includeSandbox:false,connectorIds:session.connectorIds,products:['ACCOUNTS','TRANSACTIONS','CREDIT_CARDS'],language:'pt',
    onSuccess:value=>{if(!live.current||completing||run.current!==epoch)return;const itemId=value.item?.id;if(typeof itemId!=='string'||!/^[-0-9a-f]{36}$/i.test(itemId)){setError('A Pluggy não retornou um identificador válido.');end();return;}completing=true;const pair={attemptId:session.attemptId,itemId};setPending(pair);void confirm(pair);},
    onError:()=>{if(live.current&&!completing&&run.current===epoch)setError('A Pluggy não confirmou a conexão. Confira a autorização na instituição.');end();},onClose:end});
   widget.current.init();
  }catch(e){if(live.current){setError(e instanceof Error?e.message:'Não foi possível abrir o consentimento.');setBusy(false);}lock.current=false;}
 }
 if(phone){
  const status=<>{notice?<p role="status" className="nx-detail-note">{notice}</p>:null}{error?<p role="alert" className="form-error">{error}</p>:null}{pending?<button type="button" className="button button--secondary nx-wide" disabled={!online||busy} onClick={()=>void confirm(pending)}>Conferir novo vínculo</button>:null}</>;
  return phone(<><button className="button button--primary nx-wide" type="button" disabled={!online||busy||!!pending} onClick={()=>void start()}><Plus size={20} aria-hidden="true"/>{busy?'Aguardando consentimento…':'Conectar banco'}</button>{status}</>,
   <>{controller.linkExistingBank?<button type="button" className="button button--secondary nx-wide" disabled={!online||busy||!!pending} onClick={()=>void linkExisting()}>Vincular conexão já autorizada</button>:null}<a className="button button--secondary nx-wide" href="https://meu.pluggy.ai/" target="_blank" rel="noopener noreferrer">Autorizações no Meu Pluggy</a>{status}</>);
 }
 return <section className="bank-import-match" aria-label="Conectar novo banco"><div className="liability-toolbar"><div><strong>Conectar novo banco</strong><p className="form-note">Conecte pelo MeuPluggy (uso pessoal) ou por um banco Open Finance habilitado. A conexão não importa movimentações automaticamente.</p><a className="text-button" href="https://meu.pluggy.ai/" target="_blank" rel="noopener noreferrer">Gerenciar autorizações no Meu Pluggy</a></div><button className="button button--primary" type="button" disabled={!online||busy||!!pending} onClick={()=>void start()}>{busy?'Aguardando consentimento…':'Conectar banco'}</button></div>{controller.linkExistingBank?<button type="button" className="button button--secondary" disabled={!online||busy||!!pending} onClick={()=>void linkExisting()}>Vincular conexão já autorizada</button>:null}{pending?<button type="button" className="button button--secondary" disabled={!online||busy} onClick={()=>void confirm(pending)}>Conferir novo vínculo</button>:null}{notice?<p role="status">{notice}</p>:null}{error?<p role="alert" className="form-error">{error}</p>:null}</section>;
}
