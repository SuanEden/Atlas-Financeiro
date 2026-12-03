import {useEffect,useState} from 'react';
import {decodeSettings,type CardSettings} from './card-settings';
function read(key:string){try{return decodeSettings(localStorage.getItem(key));}catch{return {};}}
export function useCardSettings(scope:string){
 const key='atlas:card-settings:v1:'+scope;
 const [entry,setEntry]=useState(()=>({key,values:read(key)}));
 useEffect(()=>{setEntry({key,values:read(key)});const listener=(e:StorageEvent)=>{if(e.key===key||e.key===null)setEntry({key,values:read(key)});};window.addEventListener('storage',listener);return()=>window.removeEventListener('storage',listener);},[key]);
 function save(id:string,settings:CardSettings){const next=decodeSettings(JSON.stringify({[id]:settings}));if(!next[id])throw Error('Configuração de cartão inválida.');const values={...read(key),...next};localStorage.setItem(key,JSON.stringify(values));setEntry({key,values});}
 return {settings:entry.key===key?entry.values:{},save};
}
