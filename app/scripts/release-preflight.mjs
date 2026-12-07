#!/usr/bin/env node
// Configuration-only guard. Does not contact Supabase or disclose environment values.
const target=process.argv.find(a=>a.startsWith('--target='))?.slice(9)??'local';
const base=process.argv.find(a=>a.startsWith('--base='))?.slice(7)??'/';
const env=process.env;
const errors=[];
const fail=message=>errors.push(message);
const url=env.VITE_SUPABASE_URL??'';
const key=env.VITE_SUPABASE_PUBLISHABLE_KEY??'';
const origin=env.VITE_ATLAS_AUTH_ORIGIN??'';
const realtime=env.VITE_ATLAS_REALTIME??'';
if(realtime&&realtime!=='0'&&(target!=='staging'||realtime!=='1'))fail('Realtime experimental somente no staging aprovado.');
if(target==='local'){
  if(url||key||origin||(env.VITE_ATLAS_REMOTE_MODE&&env.VITE_ATLAS_REMOTE_MODE!=='disabled'))fail('O ambiente local de testes não deve configurar integração hospedada.');
}else if(target==='production'||target==='staging'){
  const project=target==='production'?'zxancpaardzuqyyikwio':'eiqsrredrboxxhxwibyy';
  try{
    const u=new URL(url);
    if(u.href!=='https://'+project+'.supabase.co/')fail('Projeto Supabase incompatível com o destino.');
  }catch{fail('URL Supabase inválida.');}
  if(!/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(key))fail('Use exclusivamente uma chave publicável Supabase.');
  if(target==='production'){
    if(base!=='/Atlas-Financeiro/')fail('Base de publicação GitHub Pages inválida.');
    if(env.GITHUB_REF_NAME!=='main')fail('A publicação oficial exige a branch main.');
    if(origin&&origin!=='https://suaneden.github.io')fail('Origem OAuth de produção incompatível.');
  }else{
    try{const o=new URL(origin);if(o.protocol!=='https:'||o.origin!==origin||o.origin==='https://suaneden.github.io')fail('Use uma origem HTTPS de staging separada.');}catch{fail('Origem de staging inválida.');}
  }
}else fail('Destino inválido.');
if(errors.length){for(const e of errors)console.error('ERRO preflight: '+e);process.exitCode=1;}
else console.log('Atlas preflight: configuração '+target+' aprovada.');
