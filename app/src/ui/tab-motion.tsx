/* Animação dos títulos das abas no celular, sobre as abas que cada tela já tem:
   um destaque desliza até a escolhida e o conteúdo entra pelo lado tocado. */
import {useLayoutEffect,useRef} from 'react';
import './tab-motion.css';

const phone=()=>typeof matchMedia==='function'&&matchMedia('(max-width:760px)').matches;
const still=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Vai dentro do grupo de botões; acompanha aria-selected, aria-pressed ou .is-active. */
export function TabMark(){
  const mark=useRef<HTMLSpanElement>(null);
  useLayoutEffect(()=>{
    const span=mark.current!,list=span.parentElement!;
    let last:HTMLElement|null=null;
    const place=()=>{
      const tab=list.querySelector<HTMLElement>(':scope>[aria-selected="true"],:scope>[aria-pressed="true"],:scope>.is-active');
      const ready=!!tab&&tab.offsetWidth>0;
      list.classList.toggle('nx-has-mark',ready);
      if(!ready)return;
      span.style.width=tab.offsetWidth+'px';span.style.height=tab.offsetHeight+'px';
      span.style.transform=`translate(${tab.offsetLeft}px,${tab.offsetTop}px)`;
      /* título escolhido fora da vista: rola só a fileira, nunca a página */
      if(tab!==last&&list.scrollWidth>list.clientWidth)list.scrollTo?.({left:tab.offsetLeft-(list.clientWidth-tab.offsetWidth)/2,behavior:still()?'auto':'smooth'});
      last=tab;
    };
    place();
    const changes=new MutationObserver(place);
    changes.observe(list,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-selected','aria-pressed','class']});
    const sizes=typeof ResizeObserver==='function'?new ResizeObserver(place):undefined;
    sizes?.observe(list);
    return()=>{changes.disconnect();sizes?.disconnect();list.classList.remove('nx-has-mark');};
  },[]);
  return <span ref={mark} className="nx-tab-mark" aria-hidden="true"/>;
}

/* Sem remontar o conteúdo, para não perder o que foi digitado. */
export function useTabSlide(target:()=>Element|null|undefined,index:number){
  const previous=useRef(index);
  useLayoutEffect(()=>{
    const from=previous.current;previous.current=index;
    if(from===index||from<0||index<0||!phone()||still())return;
    const panel=target() as HTMLElement|null|undefined;
    if(!panel?.animate)return;
    const host=panel.parentElement!,easing='cubic-bezier(.2,.75,.25,1)';
    host.classList.add('nx-sliding');
    const slide=panel.animate([{opacity:0,transform:`translateX(${index>from?32:-32}px)`},{opacity:1,transform:'none'}],{duration:320,easing});
    [...panel.children].slice(0,4).forEach((child,i)=>child.animate?.([{opacity:0,translate:'0 12px'},{opacity:1,translate:'0 0'}],{duration:360,delay:i*70,easing,fill:'backwards'}));
    const done=()=>host.classList.remove('nx-sliding');
    slide.onfinish=done;slide.oncancel=done;
    /* o aviso de cancelamento chega atrasado e tiraria o recorte da animação seguinte */
    return()=>{slide.onfinish=null;slide.oncancel=null;slide.cancel();done();};
  },[index]);
}
