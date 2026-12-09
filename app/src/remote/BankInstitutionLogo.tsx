import {useState} from 'react';
import {Landmark} from 'lucide-react';
export function BankInstitutionLogo({imageUrl,name}:{imageUrl?:string|undefined;name?:string}){
 const [failed,setFailed]=useState<string>();
 return <span className="nexo-bank-logo" aria-hidden="true">{imageUrl&&failed!==imageUrl?<img src={imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" onError={()=>setFailed(imageUrl)}/>:name?<strong className="nexo-bank-initials">{name.trim().slice(0,2).toLocaleUpperCase('pt-BR')}</strong>:<Landmark size={25}/>}</span>;
}
