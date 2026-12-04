import art from './opening-art.txt?raw';
import {useEffect,useState,type ReactNode} from 'react';
import {ShieldCheck} from 'lucide-react';
export function AccessShell({children,busy=false}:{children?:ReactNode;busy?:boolean}){
 const [slow,setSlow]=useState(false);
 useEffect(()=>{setSlow(false);if(!busy)return;const timer=window.setTimeout(()=>setSlow(true),10000);return()=>window.clearTimeout(timer);},[busy]);
 let theme='dark';try{if(localStorage.getItem('atlas-financeiro:theme:v2')==='light')theme='light';}catch{}
 return <main data-theme={theme} className="app-shell access-page atlas-premium-access"><section className="atlas-premium-card"><aside className="atlas-premium-hero"><div className="atlas-premium-kicker">ATLAS · FINANÇAS PESSOAIS</div><div className="atlas-premium-art-scene"><img className="atlas-premium-art" src={'data:image/gif;base64,'+art.trim()} alt="" aria-hidden="true"/></div><div><h2>Clareza para suas decisões.</h2><p>Organize o presente. Construa o futuro.</p></div></aside><div className="atlas-premium-content"><span className="brand-mark" aria-hidden="true">A</span><h1>Atlas Financeiro</h1><p className="atlas-premium-subtitle">Bem-vindo ao seu espaço financeiro.</p>{busy?<div className="atlas-premium-progress" role="status">{slow?<><p>A verificação está demorando. Seus dados permanecem preservados.</p><button type="button" className="button button--secondary" onClick={()=>location.reload()}>Tentar novamente</button></>:<><p>Conferindo acesso seguro…</p><div className="atlas-login-track" aria-hidden="true"><span/></div></>}</div>:null}{children}<p className="atlas-premium-security"><ShieldCheck size={16}/> Acesso seguro e privado</p></div></section></main>;
}
