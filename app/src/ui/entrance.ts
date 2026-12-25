import './entrance.css';

const PLAYED='nexo.bank.entrance';
const OFF='nexo.bank.entrance-off';

/** Toca uma vez a cada entrada (sessão da aba); recarregar não repete. Um toque pula. */
export function playEntrance(base:string){
  try{
    if(localStorage.getItem(OFF)||sessionStorage.getItem(PLAYED))return;
    sessionStorage.setItem(PLAYED,'1');
  }catch{return;}
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box=document.createElement('div');
  box.className='nexo-entrance';
  box.dataset.theme=localStorage.getItem('atlas-financeiro:theme:v2')==='light'?'light':'dark';
  box.setAttribute('aria-hidden','true');
  const bars=[[52,152,48],[102,122,78],[152,138,62],[202,86,114]]
    .map(([x,y,h],i)=>`<rect class="ne-bar ne-b${i+1}" x="${x}" y="${y}" width="26" height="${h}" rx="9"/>`).join('');
  const nodes=[[65,134],[115,104],[165,120],[215,68]]
    .map(([x,y],i)=>`<circle class="ne-node ne-n${i+1}" cx="${x}" cy="${y}" r="7"/>`).join('');
  box.innerHTML=`<svg viewBox="0 0 280 250"><defs><linearGradient id="ne-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8ff00"/><stop offset="1" stop-color="#4e7900"/></linearGradient><clipPath id="ne-clip"><rect x="88" y="78" width="104" height="104" rx="28"/></clipPath></defs>
<g class="ne-bars"><path class="ne-base" d="M40 206H240"/>${bars}</g>
<g class="ne-net"><path class="ne-line" d="M65 134L115 104L165 120L215 68"/>${nodes}</g>
<circle class="ne-ring" cx="140" cy="130" r="56"/>
<g class="ne-logo"><image href="${base}nexo-brand.svg" x="88" y="78" width="104" height="104" clip-path="url(#ne-clip)"/></g></svg>
<strong>NEXO <span>Bank</span></strong><small>Seu dinheiro, conectado.</small>`;
  document.body.append(box);
  const started=performance.now();
  let gone=false;
  const leave=()=>{if(gone)return;gone=true;box.classList.add('is-leaving');setTimeout(()=>box.remove(),460);};
  box.addEventListener('click',leave);
  // Espera a animação e o app ficar pronto, sem passar de 6 s (os avisos de demora continuam acessíveis).
  const wait=()=>{
    if(gone)return;
    const age=performance.now()-started;
    if(age>=(calm?900:3100)&&(!document.querySelector('#root .atlas-opening')||age>6000))leave();
    else setTimeout(wait,150);
  };
  wait();
}
