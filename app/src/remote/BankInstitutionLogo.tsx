import {useState} from 'react';
import {Landmark} from 'lucide-react';
export function BankInstitutionLogo({imageUrl}:{imageUrl?:string|undefined}){
 const [failed,setFailed]=useState<string>();
 return <span className="nexo-bank-logo" aria-hidden="true">{imageUrl&&failed!==imageUrl?<img src={imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" onError={()=>setFailed(imageUrl)}/>:<Landmark size={25}/>}</span>;
}
