import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const script=fileURLToPath(new URL('../scripts/release-preflight.mjs',import.meta.url));
const prod={VITE_SUPABASE_URL:'https://zxancpaardzuqyyikwio.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_synthetic_123456',GITHUB_REF_NAME:'main'};
function check(target:string,overrides:Record<string,string>={},base='/Atlas-Financeiro/'){
  return spawnSync(process.execPath,[script,'--target='+target,'--base='+base],{encoding:'utf8',env:{...process.env,VITE_SUPABASE_URL:'',VITE_SUPABASE_PUBLISHABLE_KEY:'',VITE_ATLAS_AUTH_ORIGIN:'',VITE_ATLAS_REMOTE_MODE:'',VITE_ATLAS_REALTIME:'',GITHUB_REF_NAME:'',...overrides}});
}
describe('preflight Atlas isolado',()=>{
  it('aceita local e recusa configuração hospedada no teste local',()=>{
    expect(check('local').status).toBe(0);expect(check('local',prod).status).toBe(1);
  });
  it('exige projeto e branch oficiais, base correta e chave publicável',()=>{
    expect(check('production',prod).status).toBe(0);
    expect(check('production',{...prod,VITE_ATLAS_REALTIME:'1'}).status).toBe(1);
    expect(check('production',{...prod,GITHUB_REF_NAME:'preview'}).status).toBe(1);
    expect(check('production',prod,'/').status).toBe(1);
    expect(check('production',{...prod,VITE_SUPABASE_URL:'https://eiqsrredrboxxhxwibyy.supabase.co'}).status).toBe(1);
    expect(check('production',{...prod,VITE_ATLAS_AUTH_ORIGIN:'https://example.invalid'}).status).toBe(1);
    const secret='sb_secret_synthetic_not_for_browser';
    const rejected=check('production',{...prod,VITE_SUPABASE_PUBLISHABLE_KEY:secret});
    expect(rejected.status).toBe(1);expect(rejected.stdout+rejected.stderr).not.toContain(secret);
  });
  it('staging não pode usar produção nem origem oficial',()=>{
    const s={...prod,VITE_SUPABASE_URL:'https://eiqsrredrboxxhxwibyy.supabase.co',VITE_ATLAS_AUTH_ORIGIN:'https://staging.example.invalid'};
    expect(check('staging',s).status).toBe(0);
    expect(check('staging',{...s,VITE_ATLAS_REALTIME:'1'}).status).toBe(0);
    expect(check('staging',{...s,VITE_SUPABASE_URL:prod.VITE_SUPABASE_URL}).status).toBe(1);
    expect(check('staging',{...s,VITE_ATLAS_AUTH_ORIGIN:'https://suaneden.github.io'}).status).toBe(1);
  });
});
