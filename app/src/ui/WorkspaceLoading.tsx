import {useEffect,useState} from 'react';

import {Home,ListRestart,WalletCards,CalendarDays} from 'lucide-react';
export function WorkspaceLoading(){
 const [slow,setSlow]=useState(false);
 useEffect(()=>{const timer=window.setTimeout(()=>setSlow(true),12000);return()=>window.clearTimeout(timer);},[]);
 return <section className="page-content atlas-workspace-loading" aria-busy="true" aria-label="Carregando dados financeiros"><div className="page-heading"><div><p className="section-kicker">VISÃO FINANCEIRA</p><h1>Visão geral</h1></div></div><div className="atlas-skeleton-grid" aria-hidden="true">{[0,1,2].map(i=><div key={i}><span/><span/></div>)}</div><div className="atlas-workspace-loading-status" role="status"><img src={`${import.meta.env.BASE_URL}opening-art.gif`} alt=""/><strong>Carregando seus dados financeiros…</strong><div className="atlas-login-track" aria-hidden="true"><span/></div>{slow?<><p>O carregamento está demorando. Seus dados permanecem preservados.</p><button className="button button--secondary" onClick={()=>location.reload()}>Tentar novamente</button></>:null}</div></section>
}
export function WorkspaceLoadingShell(){
 let dark=true;try{dark=localStorage.getItem('atlas-financeiro:theme:v2')!=='light';}catch{}
 return <main className="app-shell" data-theme={dark?'dark':'light'}><aside className="sidebar"><div className="brand"><img className="brand-mark" src={`${import.meta.env.BASE_URL}nexo-brand.svg`} alt="" aria-hidden="true"/><strong>NEXO Bank</strong></div><div className="sidebar-section-label">ESPAÇO FINANCEIRO</div><nav aria-label="Navegação em preparação">{[{label:'Início',Icon:Home},{label:'Movimentações',Icon:ListRestart},{label:'Contas',Icon:WalletCards},{label:'Planejamento',Icon:CalendarDays}].map(({label,Icon})=><button key={label} disabled><Icon size={19}/><span>{label}</span></button>)}</nav></aside><section className="workspace"><header className="topbar"><div className="topbar-context"><span>NEXO BANK</span><strong>Visão geral</strong></div></header><WorkspaceLoading/></section></main>
}
