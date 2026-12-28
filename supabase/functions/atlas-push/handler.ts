/**
 * Envia os avisos de vencimento (Web Push sem conteúdo: o texto fixo está no sw.js).
 * Chamada somente pelo agendamento, com segredo próprio. Publicar só com autorização.
 */
type Env=(name:string)=>string|undefined;
type Options={env:Env;fetch?:typeof fetch;now?:()=>number};
const hosts=/^(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;
const b64=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=(text:string)=>Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=(value:unknown)=>b64(new TextEncoder().encode(JSON.stringify(value)));
/** dia de Brasília, AAAA-MM-DD */
export const brazilDay=(now:number)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);

export async function vapidHeader(endpoint:string,publicKey:string,privateKey:string,subject:string,now:number){
  const point=unb64(publicKey);
  if(point.length!==65||point[0]!==4)throw new Error('VAPID public key inválida');
  const key=await crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:b64(point.slice(1,33)),y:b64(point.slice(33)),d:privateKey},{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const body=json({typ:'JWT',alg:'ES256'})+'.'+json({aud:new URL(endpoint).origin,exp:Math.floor(now/1000)+12*3600,sub:subject});
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(body));
  return 'vapid t='+body+'.'+b64(new Uint8Array(signature))+', k='+publicKey;
}

export function createPushHandler({env,fetch:request=fetch,now=Date.now}:Options){
  return async function(req:Request):Promise<Response>{
    const secret=env('ATLAS_PUSH_CRON_SECRET'),url=env('SUPABASE_URL'),service=env('SUPABASE_SERVICE_ROLE_KEY');
    const publicKey=env('ATLAS_PUSH_PUBLIC_KEY'),privateKey=env('ATLAS_PUSH_PRIVATE_KEY'),subject=env('ATLAS_PUSH_SUBJECT');
    if(!secret||secret.length<32||!url||!service||!publicKey||!privateKey||!subject)return new Response('not configured',{status:503});
    if(req.method!=='POST'||req.headers.get('x-atlas-cron')!==secret)return new Response('denied',{status:401});
    const rpc=async(name:string,args:Record<string,unknown>)=>{
      const response=await request(new URL('/rest/v1/rpc/'+name,url),{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json','Content-Profile':'api'},body:JSON.stringify(args)});
      if(!response.ok)throw new Error('rpc '+name+' '+response.status);
      const text=await response.text();return text?JSON.parse(text) as unknown:null;
    };
    const today=brazilDay(now());
    const endpoints=await rpc('atlas_push_due',{p_today:today}) as string[];
    let sent=0,removed=0,failed=0;
    for(const endpoint of endpoints){
      try{
        const target=new URL(endpoint);
        if(target.protocol!=='https:'||!hosts.test(target.hostname))throw new Error('host');
        const response=await request(target,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:await vapidHeader(endpoint,publicKey,privateKey,subject,now()),TTL:'43200',Urgency:'normal'}});
        const gone=response.status===404||response.status===410;
        if(!response.ok&&!gone)throw new Error('push '+response.status);
        await rpc('atlas_push_mark',{p_endpoint:endpoint,p_today:today,p_gone:gone});
        if(gone)removed++;else sent++;
      }catch{failed++;}
    }
    return Response.json({sent,removed,failed});
  };
}
