import {assertIsoDate} from '../domain';
type Reminder={id:string;kind:string;name:string;date:string;amountCents:bigint};
const text=(s:string)=>s.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
function fold(line:string){
 const encoder=new TextEncoder();let part='',result:string[]=[];
 for(const ch of line){if(encoder.encode(part+ch).length>75){result.push(part);part=' '+ch;}else part+=ch;}result.push(part);return result.join('\r\n');
}
/** Generic all-day reminders. No financial amounts or descriptions leave the app. */
export async function calendarReminders(items:readonly Reminder[],today:string,scope:string,createdAt=new Date().toISOString()){
 assertIsoDate(today);
 const stamp=new Date(createdAt).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Atlas Financeiro//Vencimentos//PT-BR','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
 const seen=new Set<string>();
 for(const item of items){
  assertIsoDate(item.date);if(item.date<today)continue;
  const key=JSON.stringify([scope,item.kind,item.id,item.date]);if(seen.has(key))continue;seen.add(key);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  const uid=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')+'@atlas-financeiro';
  const title=item.kind==='goal'?'Revisar meta no Atlas':'Conferir vencimento no Atlas';
  lines.push('BEGIN:VEVENT','UID:'+uid,'DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+item.date.replaceAll('-',''),'SUMMARY:'+text(title),'DESCRIPTION:'+text('Abra o Atlas Financeiro para conferir os dados atualizados. Este lembrete não confirma pagamento.'),'CLASS:PRIVATE','TRANSP:TRANSPARENT','BEGIN:VALARM','TRIGGER:-P1D','ACTION:DISPLAY','DESCRIPTION:'+text(title),'END:VALARM','END:VEVENT');
 }
 return lines.map(fold).join('\r\n')+'\r\n';
}
