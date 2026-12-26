/* Títulos das abas com destaque que desliza e conteúdo que entra pelo lado escolhido. Ainda não usado nas telas. */
import {useLayoutEffect,useRef,useState,type KeyboardEvent,type ReactNode} from 'react';
import type {LucideIcon} from 'lucide-react';
import './animated-tabs.css';

export type TabItem={id:string;label:string;Icon?:LucideIcon};

export function AnimatedTabs({label,items,value,onChange,idBase}:{label:string;items:readonly TabItem[];value:string;onChange:(id:string)=>void;idBase:string}){
  const list=useRef<HTMLDivElement>(null);
  const [mark,setMark]=useState<{x:number;width:number}>();
  const names=items.map(item=>item.label).join('|');
  useLayoutEffect(()=>{
    const element=list.current!;
    const measure=()=>{
      const tab=element.querySelector<HTMLElement>('[aria-selected="true"]');
      if(!tab){setMark(undefined);return;}
      setMark({x:tab.offsetLeft,width:tab.offsetWidth});
      /* mantém o título escolhido visível, sem rolar a página */
      const left=tab.offsetLeft-(element.clientWidth-tab.offsetWidth)/2;
      element.scrollTo?.({left,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    };
    measure();
    if(typeof ResizeObserver!=='function')return;
    const observer=new ResizeObserver(measure);observer.observe(element);
    for(const child of element.children)observer.observe(child);
    return()=>observer.disconnect();
  },[value,names]);
  function keys(event:KeyboardEvent){
    const at=items.findIndex(item=>item.id===value),last=items.length-1;
    const next=event.key==='ArrowRight'?(at+1)%items.length:event.key==='ArrowLeft'?(at+last)%items.length:event.key==='Home'?0:event.key==='End'?last:-1;
    if(next<0)return;
    event.preventDefault();const id=items[next]!.id;onChange(id);
    list.current?.querySelector<HTMLElement>('#'+CSS.escape(idBase+'-tab-'+id))?.focus();
  }
  return <div ref={list} className="nx-tabs" role="tablist" aria-label={label} onKeyDown={keys}>
    {mark?<span className="nx-tabs-mark" aria-hidden="true" style={{width:mark.width,transform:`translateX(${mark.x}px)`}}/>:null}
    {items.map(({id,label:text,Icon})=><button key={id} type="button" role="tab" id={idBase+'-tab-'+id} aria-selected={id===value} aria-controls={idBase+'-panel'} tabIndex={id===value?0:-1} onClick={()=>onChange(id)}>
      {Icon?<Icon size={20} aria-hidden="true"/>:null}<span>{text}</span>
    </button>)}
  </div>;
}

/* O conteúdo entra da direita ao avançar e da esquerda ao voltar. */
export function TabPanel({idBase,order,value,children}:{idBase:string;order:readonly string[];value:string;children:ReactNode}){
  const [previous,setPrevious]=useState({value,back:false});
  if(previous.value!==value)setPrevious({value,back:order.indexOf(value)<order.indexOf(previous.value)});
  return <div key={value} className={'nx-tab-panel'+(previous.back?' is-back':'')} role="tabpanel" id={idBase+'-panel'} aria-labelledby={idBase+'-tab-'+value}>{children}</div>;
}
