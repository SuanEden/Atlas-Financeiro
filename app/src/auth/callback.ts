export type AuthReturn={kind:'none'}|{kind:'error'}|{kind:'code';code:string};
/** Remove sensitive URL values before async work, logs, rendering or error handling. */
export function consumeAuthReturn(href:string,replace:(path:string)=>void):AuthReturn {
  const url=new URL(href);
  // Supabase may return to the configured Site URL (/) when redirectTo is
  // not allowlisted. Consume the code there too, never show it in the URL.
  const base=import.meta.env.BASE_URL;
  const home=url.pathname===base||url.pathname===base.replace(/\/$/,'')||url.pathname===base+'index.html'||url.pathname===base+'atualizado.html';
  const isCallback=url.pathname==='/auth/callback'||url.pathname===base+'auth/callback';
  const siteUrlFallback=(url.pathname==='/'||home)&&(url.searchParams.has('code')||url.searchParams.has('error'));
  if(!isCallback&&!siteUrlFallback) return {kind:'none'};
  const codes=url.searchParams.getAll('code');
  const result:AuthReturn=codes.length===1&&codes[0]&&codes[0].length<=2048&&!url.searchParams.has('error')&&!url.hash?{kind:'code',code:codes[0]}:{kind:'error'};
  replace(import.meta.env.BASE_URL+(url.searchParams.get('local')==='1'?'?local=1':''));
  return result;
}
