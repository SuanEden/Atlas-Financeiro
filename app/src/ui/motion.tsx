import {useEffect,useLayoutEffect,useRef,useState,type PointerEvent} from 'react';
import {flushSync} from 'react-dom';
import {formatBRL} from '../domain';

const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
type Transition={finished:Promise<void>;skipTransition:()=>void};
let active:Transition|undefined;
let transitionVersion=0;
export function animateThemeChange(button:HTMLElement,change:()=>void){
 const doc=document as Document&{startViewTransition?:(callback:()=>void)=>Transition};
 if(reduced()||typeof doc.startViewTransition!=='function'){change();return;}
 active?.skipTransition();
 const root=doc.documentElement,rect=button.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
 const radius=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
 const version=++transitionVersion;
 root.style.setProperty('--nexo-theme-x',x+'px');root.style.setProperty('--nexo-theme-y',y+'px');root.style.setProperty('--nexo-theme-radius',radius+'px');
 root.dataset.nexoThemeTransition='true';
 let changed=false;
 const commit=()=>{if(!changed){changed=true;flushSync(change);}};
 const clear=()=>{if(version===transitionVersion){delete root.dataset.nexoThemeTransition;root.style.removeProperty('--nexo-theme-x');root.style.removeProperty('--nexo-theme-y');root.style.removeProperty('--nexo-theme-radius');active=undefined;}};
 try{active=doc.startViewTransition(commit);void active.finished.catch(()=>commit()).finally(clear);}
 catch{commit();clear();}
}
const lightCards='.money-summary > div,.forecast-grid > div,.account-card,.chart-studio-card,.planning-record,.bank-import-match,.nexo-investment-planning,.dashboard-columns > section,.flow-band > div,.data-action,.more-menu > button,.more-menu-tool';
let lastLight=0;
export function trackCardLight(event:PointerEvent<HTMLElement>){
 if(event.pointerType!=='mouse'||reduced()||performance.now()-lastLight<32)return;
 const card=(event.target as HTMLElement|SVGElement)?.closest<HTMLElement>(lightCards);
 if(!card||!event.currentTarget.contains(card))return;
 lastLight=performance.now();const r=card.getBoundingClientRect();
 card.style.setProperty('--nexo-light-x',event.clientX-r.left+'px');
 card.style.setProperty('--nexo-light-y',event.clientY-r.top+'px');
}
type Metric=bigint|string;
function numberOf(value:Metric):bigint|null{return typeof value==='bigint'?value:/^\d{1,15}$/.test(value)?BigInt(value):null;}
function formatted(value:Metric,n:bigint|null){return n===null?String(value):typeof value==='bigint'?formatBRL(n):String(n);}
export function AnimatedMetric({value}:{value:Metric}){
 const target=numberOf(value);
 const kind=typeof value;
 const current=useRef<{kind:string;n:bigint|null}>({kind,n:target});
 const [animated,setAnimated]=useState<{kind:string;target:bigint;n:bigint}|null>(null);
 useLayoutEffect(()=>{
  const from=current.current.kind===kind?current.current.n:null;
  current.current={kind,n:target};
  if(target===null||from===null||from===target||reduced()){setAnimated(null);return;}
  setAnimated({kind,target,n:from});
  let frame=0;const start=performance.now();
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  const stop=()=>{cancelAnimationFrame(frame);current.current={kind,n:target};setAnimated(null);};
  const update=(time:number)=>{
   if(media.matches){stop();return;}
   const p=Math.min(1,Math.max(0,(time-start)/420));
   const step=BigInt(Math.round((1-Math.pow(1-p,3))*10000));
   const n=from+(target-from)*step/10000n;
   current.current={kind,n};setAnimated(p<1?{kind,target,n}:null);
   if(p<1)frame=requestAnimationFrame(update);
  };
  frame=requestAnimationFrame(update);media.addEventListener?.('change',stop);
  return()=>{cancelAnimationFrame(frame);media.removeEventListener?.('change',stop);};
 },[target,kind]);
 const exact=formatted(value,target);
 const running=animated&&animated.kind===kind&&animated.target===target&&animated.n!==target;
 return <span className="nexo-animated-metric" title={exact}>{running?<><span className="sr-only">{exact}</span><span aria-hidden="true">{formatted(value,animated.n)}</span></>:exact}</span>;
}
/** New committed IDs, not list reordering, filter results or the initial load. */
export function useRecordHighlights(scope:string,loading:boolean,records:readonly {id:string}[]){
 const baseline=useRef<{scope:string;ids:Set<string>}|null>(null);
 useEffect(()=>{
  if(loading){baseline.current=null;return;}
  const ids=new Set(records.map(r=>r.id)),previous=baseline.current;
  baseline.current={scope,ids};
  if(!previous||previous.scope!==scope||reduced())return;
  const fresh=new Set([...ids].filter(id=>!previous.ids.has(id)));
  if(!fresh.size)return;
  for(const el of document.querySelectorAll<HTMLElement>('[data-nexo-record]')){
   if(!fresh.has(el.dataset.nexoRecord??''))continue;
   if(typeof el.animate==='function')el.animate([{outline:'2px solid var(--accent)',outlineOffset:'-2px'},{outline:'2px solid transparent',outlineOffset:'-2px'}],{duration:1000,easing:'ease-out'});
  }
 });
}
