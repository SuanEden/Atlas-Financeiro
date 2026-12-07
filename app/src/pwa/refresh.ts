/**
 * Explicit refresh of the application shell, never a storage reset.
 * The deployed worker already uses network-first navigation. A unique query
 * and no-store probe avoid cached HTML; versioned asset URLs load the new code.
 * No unregister, skipWaiting, CacheStorage deletion, localStorage or IDB writes.
 */
export async function refreshAtlas(canNavigate:()=>boolean):Promise<void>{
 if(navigator.onLine===false)throw new Error('Sem conexão. Conecte-se à internet para atualizar o Atlas.');
 const target=new URL(import.meta.env.BASE_URL,location.origin);
 const current=new URL(location.href);
 target.search=current.search;
 // Do not repeat an OAuth callback or copy authentication material into a refresh URL.
 for(const name of ['code','error','error_description','error_code','access_token','refresh_token','provider_token','provider_refresh_token','token_type','expires_in','expires_at'])target.searchParams.delete(name);
 target.searchParams.set('atlas-refresh',String(Date.now()));
 let response:Response;
 try{response=await fetch(target,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(8000)});}
 catch{throw new Error('Não foi possível consultar a versão. Confira a conexão e tente novamente. Seus dados continuam preservados.');}
 if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw new Error('A versão não pôde ser consultada. Seus dados continuam preservados.');
 // Do not force activation of a waiting worker: other tabs may be saving.
 // Registration on the next page will also check for an updated worker.
 if(!canNavigate())throw new Error('Há uma operação em andamento. Aguarde sua conclusão antes de atualizar.');
 location.replace(target.href);
}
