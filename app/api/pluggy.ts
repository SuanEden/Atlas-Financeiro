/** Legacy Node adapter uses the same owner-verified gateway as the deployed Edge Function. */
import type {IncomingMessage,ServerResponse} from 'node:http';
import {createPluggyHandler} from '../../supabase/functions/atlas-pluggy/handler';
const handler=createPluggyHandler({env:name=>process.env[name]??(name==='SUPABASE_URL'?process.env.VITE_SUPABASE_URL:name==='SUPABASE_ANON_KEY'?process.env.VITE_SUPABASE_PUBLISHABLE_KEY:undefined)});
export default async function pluggy(req:IncomingMessage,res:ServerResponse){
 try{
  const headers=new Headers();
  for(const [name,value] of Object.entries(req.headers)){if(Array.isArray(value))for(const entry of value)headers.append(name,entry);else if(value!==undefined)headers.set(name,value);}
  const response=await handler(new Request(new URL(req.url??'/','https://atlas-gateway.invalid'),{method:req.method??'GET',headers}));
  res.statusCode=response.status;response.headers.forEach((value,name)=>res.setHeader(name,value));res.end(await response.text());
 }catch{res.statusCode=503;res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:'Serviço bancário temporariamente indisponível.'}));}
}
