import {describe,expect,it} from 'vitest';
import {recoveryFixture} from '../../tests/recovery-fixture';
import {createPushHandler,brazilDay} from '../../../supabase/functions/atlas-push/handler';
import {reminderDates} from '../ui/DueSoonCard';

const b64=(bytes:ArrayBuffer|Uint8Array)=>Buffer.from(bytes as Uint8Array).toString('base64url');
async function setup(status:number,endpoint='https://fcm.googleapis.com/fcm/send/abc'){
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const env:Record<string,string>={ATLAS_PUSH_CRON_SECRET:'s'.repeat(32),SUPABASE_URL:'https://synthetic.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'synthetic',
    ATLAS_PUSH_PUBLIC_KEY:b64(await crypto.subtle.exportKey('raw',pair.publicKey)),ATLAS_PUSH_PRIVATE_KEY:(await crypto.subtle.exportKey('jwk',pair.privateKey)).d!,ATLAS_PUSH_SUBJECT:'mailto:avisos@example.com'};
  const calls:{url:string;init:RequestInit}[]=[];
  const request=(async(input:string|URL,init:RequestInit)=>{
    const url=String(input);calls.push({url,init});
    if(url.endsWith('atlas_push_due'))return Response.json([endpoint]);
    return new Response(url.includes('/rpc/')?'':null,{status:url.includes('/rpc/')?200:status});
  }) as typeof fetch;
  const handler=createPushHandler({env:name=>env[name],fetch:request,now:()=>Date.parse('2026-12-28T11:00:00Z')});
  const run=(secret=env.ATLAS_PUSH_CRON_SECRET!)=>handler(new Request('https://synthetic.supabase.co/functions/v1/atlas-push',{method:'POST',headers:{'x-atlas-cron':secret}}));
  return {run,calls,pair};
}

describe('avisos de vencimento',()=>{
  it('recusa chamada sem o segredo do agendamento',async()=>{
    const {run,calls}=await setup(201);
    expect((await run('x'.repeat(32))).status).toBe(401);
    expect(calls).toEqual([]);
  });
  it('envia sem conteúdo, com assinatura válida, e marca o dia de Brasília',async()=>{
    const {run,calls,pair}=await setup(201);
    expect(await (await run()).json()).toEqual({sent:1,removed:0,failed:0});
    const push=calls[1]!,header=(push.init.headers as Record<string,string>).Authorization!;
    expect(push.init.body).toBeUndefined();
    const [head,body,signature]=header.slice('vapid t='.length).split(', k=')[0]!.split('.');
    expect(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pair.publicKey,Buffer.from(signature!,'base64url'),new TextEncoder().encode(head+'.'+body))).toBe(true);
    expect(JSON.parse(String(calls[2]!.init.body))).toMatchObject({p_today:'2026-12-28',p_gone:false});
    expect(brazilDay(Date.parse('2026-12-28T02:00:00Z'))).toBe('2026-12-27');
  });
  it('apaga aparelho que não existe mais e não chama endereço fora dos serviços de aviso',async()=>{
    const gone=await setup(410);
    expect(await (await gone.run()).json()).toEqual({sent:0,removed:1,failed:0});
    const other=await setup(201,'https://example.com/x');
    expect(await (await other.run()).json()).toEqual({sent:0,removed:0,failed:1});
    expect(other.calls).toHaveLength(1);
  });
  it('só envia datas, sem repetir nem incluir as passadas',()=>{
    const dates=reminderDates(recoveryFixture(),[],'2026-10-26');
    expect(dates).toEqual([...new Set(dates)].sort());
    expect(dates.every(date=>/^\d{4}-\d{2}-\d{2}$/.test(date)&&date>='2026-10-26')).toBe(true);
  });
});
