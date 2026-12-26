import {useEffect,useState} from 'react';

export function usePhone(){
  const read=()=>typeof matchMedia==='function'&&matchMedia('(max-width:760px)').matches;
  const [phone,setPhone]=useState(read);
  useEffect(()=>{if(typeof matchMedia!=='function')return;const media=matchMedia('(max-width:760px)'),change=()=>setPhone(media.matches);change();media.addEventListener('change',change);return()=>media.removeEventListener('change',change);},[]);
  return phone;
}
