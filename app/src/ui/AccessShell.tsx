import type {ReactNode} from 'react';
import {OpeningScreen} from './OpeningScreen';
import {Landmark,ShieldCheck,Target,WalletCards} from 'lucide-react';
import './login.css';

/* Entrada no mesmo padrão do app: à esquerda (em cima, no celular) o que ele mostra,
   sem valores reais; o acesso fica ao lado (embaixo, no celular). */
export function AccessShell({children,busy=false}:{children?:ReactNode;busy?:boolean}){
 if(busy)return <OpeningScreen message="Conferindo acesso seguro…"/>;
 let theme='dark';try{if(localStorage.getItem('atlas-financeiro:theme:v2')==='light')theme='light';}catch{}
 const mark=`${import.meta.env.BASE_URL}nexo-brand.svg`;
 return <main data-theme={theme} className="app-shell access-page nx-login">
  <section className="nx-login-show">
   <header className="nx-login-brand"><img src={mark} alt="" aria-hidden="true"/><h1>NEXO Bank</h1></header>
   <h2>Sua vida financeira, conectada.</h2>
   <div className="nx-login-hero" aria-hidden="true"><span>Você tem hoje</span><strong>R$ ••••</strong><p>Pode gastar mais <b>R$ ••••</b> até o fim do mês</p></div>
   <ul>
    <li><i style={{color:'var(--nexo-primary)'}}><WalletCards size={20} aria-hidden="true"/></i><span><b>Seu dinheiro do dia</b><small>Quanto pode gastar</small></span></li>
    <li><i style={{color:'var(--nexo-cat-transporte)'}}><Landmark size={20} aria-hidden="true"/></i><span><b>Bancos conectados</b><small>Tudo num só lugar</small></span></li>
    <li><i style={{color:'var(--nexo-cat-lazer)'}}><Target size={20} aria-hidden="true"/></i><span><b>Limites e metas</b><small>Avisa antes de estourar</small></span></li>
   </ul>
  </section>
  <section className="nx-login-card" aria-label="Acesso">
   <p className="nx-login-title">Entrar</p>
   <p className="nx-login-sub">Use sua conta Google para ver seus dados.</p>
   {children}
   <p className="nx-login-security"><ShieldCheck size={16} aria-hidden="true"/> Acesso seguro e privado</p>
  </section>
 </main>;
}

export function GoogleMark(){
 return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.8 10.2H12v3.9h5.6c-.5 2.5-2.7 3.9-5.6 3.9a6 6 0 1 1 0-12c1.5 0 2.9.5 3.9 1.5l2.9-2.9A10 10 0 1 0 12 22c5.8 0 9.7-4.1 9.7-9.8 0-.7 0-1.3-.1-2z"/></svg>;
}
