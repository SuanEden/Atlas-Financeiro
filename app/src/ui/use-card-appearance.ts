import {useState,useEffect} from 'react';
import {cardThemes} from './card-themes';
const valid=(v:unknown):v is string=>typeof v==='string'&&(v===''||cardThemes.some(t=>t.id===v));
export function decodeCardThemes(raw:string|null):Record<string,string>{
 try{const value:unknown=JSON.parse(raw??'{}');if(!value||typeof value!=='object'||Array.isArray(value))return {};return Object.fromEntries(Object.entries(value).filter(([id,theme])=>/^[0-9a-f-]{36}$/i.test(id)&&valid(theme)));}catch{return {};}
}
function read(key:string){try{return decodeCardThemes(localStorage.getItem(key));}catch{return {};}}
export function useCardAppearance(scope:string,source:'manual'|'connected'){
 const key='atlas:card-appearance:v1:'+scope+':'+source;
 const [entry,setEntry]=useState(()=>({key,values:read(key)}));
 const [error,setError]=useState('');
 useEffect(()=>{setEntry({key,values:read(key)});setError('');const listen=(e:StorageEvent)=>{if(e.key===key||e.key===null)setEntry({key,values:read(key)});};window.addEventListener('storage',listen);return()=>window.removeEventListener('storage',listen);},[key]);
 function choose(id:string,value:string){if(!valid(value)||!/^[0-9a-f-]{36}$/i.test(id))return;try{const values={...read(key),[id]:value};localStorage.setItem(key,JSON.stringify(values));setEntry({key,values});setError('');}catch{setError('Não foi possível salvar a aparência neste navegador.');}}
 return {themes:entry.key===key?entry.values:{},choose,error};
}
