import './granary.css';

const PENDING='nexo.bank.granary';

/** Chamado ao tocar no número da versão: o celeiro toca quando o app recarregar. */
export function queueGranary(queued=true){
  try{queued?sessionStorage.setItem(PENDING,'1'):sessionStorage.removeItem(PENDING);}catch{/* sem armazenamento, só não anima */}
}

/** Toca o celeiro se houve uma atualização pedida. Um toque pula. */
export function playGranary(base:string){
  try{
    if(!sessionStorage.getItem(PENDING))return false;
    sessionStorage.removeItem(PENDING);
  }catch{return false;}
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box=document.createElement('div');
  box.className='nexo-granary';
  box.dataset.theme=localStorage.getItem('atlas-financeiro:theme:v2')==='light'?'light':'dark';
  box.setAttribute('aria-hidden','true');
  box.innerHTML='<div class="ng-stage"><canvas width="780" height="1560"></canvas><strong>NEXO <span>BANK</span></strong><small>Versão atualizada.</small></div>';
  document.body.append(box);
  const fit=()=>box.style.setProperty('--ng-scale',String(Math.min(innerWidth/390,innerHeight/780,1.3)));
  fit();window.addEventListener('resize',fit);
  const started=performance.now();
  let gone=false;
  const leave=()=>{if(gone)return;gone=true;window.removeEventListener('resize',fit);box.classList.add('is-leaving');setTimeout(()=>box.remove(),460);};
  box.addEventListener('click',leave);
  drawGranary(box,base,calm);
  const wait=()=>{
    if(gone)return;
    const age=performance.now()-started;
    if(age>=(calm?900:5000)&&(!document.querySelector('#root .atlas-opening')||age>7000))leave();
    else setTimeout(wait,150);
  };
  wait();
  return true;
}

const ease=(t:number)=>t<0?0:t>1?1:t*t*(3-2*t);

/** Celeiro de José (Gênesis 41): grãos de ouro enchem o celeiro e viram o N do NEXO. */
function drawGranary(box:HTMLElement,base:string,calm:boolean){
  const g=box.querySelector('canvas')?.getContext('2d');
  if(!g)return;
  g.scale(2,2);
  const light=box.dataset.theme==='light';
  const gold:[number,number,number]=light?[176,128,28]:[233,196,106];
  const goldCss=`rgb(${gold.join(',')})`;
  const logo=new Image();
  logo.onload=()=>{
    if(calm){g.drawImage(logo,85,170,220,220);return;}
    const probe=document.createElement('canvas');probe.width=probe.height=220;
    const p=probe.getContext('2d');
    if(!p)return;
    p.drawImage(logo,0,0,220,220);
    const data=p.getImageData(0,0,220,220).data;
    let seed=5;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
    const points:{x:number;y:number;r:number;g:number}[]=[];
    for(let y=0;y<220;y+=3)for(let x=0;x<220;x+=3){
      const k=(y*220+x)*4;
      if(data[k+3]!>200)points.push({x:x+85+random(),y:y+170+random(),r:data[k]!,g:data[k+1]!});
    }
    points.sort(()=>random()-.5);
    const grains=points.map((mark,i)=>{
      const fill=i/points.length;
      return {mark,x:128+random()*134,y:449-fill*190+random()*14-7,delay:fill*1.7+random()*.12,phase:random()*6.28,size:1.1+random()*.9};
    });
    const silo=new Path2D('M120 455V290C120 185 270 185 270 290V455Z');
    const begin=performance.now();
    const frame=(now:number)=>{
      if(!box.isConnected)return;
      const t=(now-begin)/1000*1.2;
      g.clearRect(0,0,390,780);
      const out=ease((t-3.1)/.7);
      g.save();g.globalAlpha=1-out;g.strokeStyle=goldCss;g.lineWidth=1.2;g.setLineDash([720]);g.lineDashOffset=720*(1-ease(t));g.stroke(silo);g.setLineDash([]);
      g.globalAlpha=(1-out)*.35*ease((t-.6)/.6);g.beginPath();g.moveTo(96,462);g.lineTo(294,462);g.stroke();g.restore();
      const glow=ease((t-4.2)/.8);
      if(glow>0){
        const halo=g.createRadialGradient(195,280,0,195,280,190);
        halo.addColorStop(0,`rgba(166,255,0,${.13*glow})`);halo.addColorStop(1,'rgba(166,255,0,0)');
        g.fillStyle=halo;g.fillRect(0,60,390,440);
      }
      const faded=1-ease((t-4.6)/.6);
      for(const q of grains){
        const fall=Math.min(1,Math.max(0,(t-.5-q.delay)/.55));
        if(fall<=0||faded<=0)continue;
        let x=195+(q.x-195)*ease(fall*1.4),y=150+(q.y-150)*fall*fall;
        const move=ease((t-3.15-(1-q.delay/1.9)*.5-q.phase/25)/1.05);
        if(move>0){
          const arc=Math.sin(move*Math.PI);
          x=q.x+(q.mark.x-q.x)*move+Math.cos(q.phase+move*4)*38*arc;
          y=q.y+(q.mark.y-q.y)*move+Math.sin(q.phase+move*4)*22*arc-30*arc;
        }
        const mix=ease((move-.55)/.45);
        const lime=light?[95,148,0]:[q.mark.r,q.mark.g,10];
        const color=gold.map((v,i)=>Math.round(v+(lime[i]!-v)*mix));
        const twinkle=move>.9?1:.75+.25*Math.sin(t*3+q.phase*3);
        g.fillStyle=`rgba(${color.join(',')},${twinkle*faded})`;
        g.beginPath();g.arc(x,y,q.size*(1+move*.35),0,6.29);g.fill();
      }
      const solid=ease((t-4.55)/.7);
      if(solid>0){g.save();g.globalAlpha=solid;g.shadowColor='rgba(166,255,0,.45)';g.shadowBlur=30;g.drawImage(logo,85,170,220,220);g.restore();}
      if(t>4.3)box.classList.add('is-named');
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };
  logo.src=base+'nexo-mark.svg';
  if(calm)box.classList.add('is-named');
}
