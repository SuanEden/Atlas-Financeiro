import {useEffect,useState} from 'react';


export function OpeningScreen({message='Preparando seu espaço financeiro…',inline=false,overlay=false}:{message?:string;inline?:boolean;overlay?:boolean}) {
  const [slow,setSlow]=useState(false);
  useEffect(()=>{const timer=window.setTimeout(()=>setSlow(true),12000);return()=>window.clearTimeout(timer);},[]);
  const Element=inline||overlay?'section':'main';
  return <Element className={'atlas-opening'+(overlay?' atlas-opening--overlay':inline?' atlas-opening--inline':'')} role="status" aria-live="polite" aria-label="Abrindo NEXO Bank">
    <div className="atlas-opening-inner"><div className="atlas-opening-brand"><img className="atlas-opening-mark" src={`${import.meta.env.BASE_URL}nexo-brand.svg`} alt="" aria-hidden="true"/>NEXO Bank</div>
      <div className="atlas-opening-art" aria-hidden="true"><img src={`${import.meta.env.BASE_URL}opening-celeiro.svg`} alt=""/></div>
      <strong>Preparando seu espaço</strong><p>{message}</p>
      <div className="atlas-opening-track" aria-hidden="true"><span/></div>
      {slow?<><p>O carregamento está demorando. Seus dados locais permanecem preservados.</p><button type="button" onClick={()=>location.reload()}>Tentar novamente</button></>:null}
    </div>
  </Element>;
}
