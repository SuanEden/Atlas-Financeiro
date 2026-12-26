/* Preferências de tela do celular: esconder valores e letra grande. Valem só neste aparelho e
   mudam apenas o que aparece; dados, campos de digitação e exportações continuam iguais. */
import {useSyncExternalStore} from 'react';

export type DisplayPref='hide-values'|'large-text';
const key=(pref:DisplayPref)=>'atlas-financeiro:'+pref;
const listeners=new Set<()=>void>();
const read=(pref:DisplayPref)=>{try{return localStorage.getItem(key(pref))==='1';}catch{return false;}};
export function setDisplayPref(pref:DisplayPref,on:boolean){
  try{localStorage.setItem(key(pref),on?'1':'0');}catch{/* sem armazenamento, a escolha não é lembrada */}
  listeners.forEach(notify=>notify());
}
export function useDisplayPref(pref:DisplayPref){
  return useSyncExternalStore(notify=>{listeners.add(notify);return()=>{listeners.delete(notify);};},()=>read(pref),()=>false);
}

const money=/(?:[-+−]\s?)?R\$\s?[-−]?\d[\d.]*(?:,\d+)?/g;
export const maskMoney=(text:string)=>text.replace(money,'R$ ••••');

/* Troca os valores escritos na tela e devolve a função que os mostra de novo. */
export function hideMoneyIn(root:HTMLElement){
  const originals=new Map<Node,{real:string;masked:string}>();
  const apply=(node:Node)=>{
    if(node.nodeType===Node.TEXT_NODE){
      const text=node.nodeValue??'',saved=originals.get(node);
      if(saved&&text===saved.masked)return;
      const masked=maskMoney(text);
      if(masked===text){originals.delete(node);return;}
      originals.set(node,{real:text,masked});node.nodeValue=masked;
    }else node.childNodes.forEach(apply);
  };
  const observer=new MutationObserver(records=>{
    for(const record of records)if(record.type==='characterData')apply(record.target);else record.addedNodes.forEach(apply);
    for(const node of originals.keys())if(!node.isConnected)originals.delete(node);
  });
  apply(root);
  observer.observe(root,{subtree:true,childList:true,characterData:true});
  return()=>{
    observer.disconnect();
    originals.forEach(({real,masked},node)=>{if(node.nodeValue===masked)node.nodeValue=real;});
    originals.clear();
  };
}
