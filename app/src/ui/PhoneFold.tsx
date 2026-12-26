/* Celular: um bloco que o computador mostra na página vira uma linha (ou o botão principal)
   que abre uma janela com o mesmo conteúdo. No computador o conteúdo passa direto. */
import {createContext,useContext,useState,type ReactNode} from 'react';
import {Plus,type LucideIcon,List} from 'lucide-react';
import {Row,SheetHead} from './PhoneCategories';
import {Sheet} from './PhoneLists';
import {usePhone} from './use-phone';
import './phone-lists.css';
import './phone-planning.css';

/* Erro e aviso de quem salva aparecem também dentro da janela aberta. */
export const FoldFeedback=createContext<{error?:string;notice?:string}>({});

export function Fold({title,subtitle='',icon=List,color='var(--muted)',primary=false,defaultOpen=false,children}:{title:string;subtitle?:string;icon?:LucideIcon;color?:string;primary?:boolean;defaultOpen?:boolean;children:ReactNode}){
  const phone=usePhone(),[open,setOpen]=useState(defaultOpen),{error,notice}=useContext(FoldFeedback);
  if(!phone)return <>{children}</>;
  return <>
    {primary?<button type="button" className="button button--primary nx-wide" onClick={()=>setOpen(true)}><Plus size={20} aria-hidden="true"/>{title}</button>
      :<Row icon={icon} color={color} title={title} subtitle={subtitle} onClick={()=>setOpen(true)}/>}
    {open?<Sheet title={title} onClose={()=>setOpen(false)}><article className="history-row nx-detail">
      <SheetHead icon={primary&&icon===List?Plus:icon} color={primary?'var(--accent)':color} name={title} info={subtitle}/>
      <div className="nx-plan-sheet">{children}{error?<p className="form-error" role="alert">{error}</p>:null}{notice?<p role="status">{notice}</p>:null}</div>
    </article></Sheet>:null}
  </>;
}

export function Hero({label,value,sub,children}:{label:string;value:string;sub?:ReactNode;children?:ReactNode}){
  return <section className="nx-hero" aria-label={label}><div className="nx-hero-top"><span>{label}</span>{children}</div><strong>{value}</strong>{sub?<p>{sub}</p>:null}</section>;
}
