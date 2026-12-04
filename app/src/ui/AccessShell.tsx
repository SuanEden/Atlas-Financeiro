import art from './opening-art.txt?raw';
import type {ReactNode} from 'react';
export function AccessShell({children,busy=false}:{children?:ReactNode;busy?:boolean}){
 return <main className="app-shell access-page atlas-unified-access"><section className="access-card atlas-unified-card"><span className="brand-mark" aria-hidden="true">A</span><h1>Atlas Financeiro</h1><img className="atlas-unified-art" src={'data:image/gif;base64,'+art.trim()} alt="" aria-hidden="true"/>{busy?<p role="status">Conferindo acesso seguro…</p>:null}{children}</section></main>;
}
