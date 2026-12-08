import {useEffect,useState} from 'react';


export function OpeningScreen({message='Preparando seu espaço financeiro…'}:{message?:string}) {
  const [slow,setSlow]=useState(false);
  useEffect(()=>{const timer=window.setTimeout(()=>setSlow(true),12000);return()=>window.clearTimeout(timer);},[]);
  return <main className="atlas-opening" role="status" aria-live="polite" aria-label="Abrindo NEXO Bank">
    <div className="atlas-opening-inner"><div className="atlas-opening-brand"><img className="atlas-opening-mark" src={`${import.meta.env.BASE_URL}nexo-brand.svg`} alt="" aria-hidden="true"/>NEXO Bank</div>
      <div className="atlas-opening-art" aria-hidden="true"><img src={`${import.meta.env.BASE_URL}opening-art.gif`} alt=""/></div>
      <strong>Preparando seu espaço</strong><p>{message}</p>
      <div className="atlas-opening-track" aria-hidden="true"><span/></div>
      {slow?<><p>O carregamento está demorando. Seus dados locais permanecem preservados.</p><button type="button" onClick={()=>location.reload()}>Tentar novamente</button></>:null}
    </div>
  </main>;
}
