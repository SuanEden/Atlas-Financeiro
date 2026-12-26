import {openFullReport} from './full-report';
import { expect, test, type Page } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

async function syntheticApp(page:Page) {
  await page.route('**/src/main.tsx',route=>route.fulfill({contentType:'application/javascript',body:"import '/tests/auth-browser-entry.tsx';"}));
  await page.goto('/');
  await expect(page.getByRole('button',{name:'Entrar com Google',exact:true})).toBeVisible();
}
async function navigateBackup(page:Page) {
  const mobile=(page.viewportSize()?.width??1280)<761;
  if(mobile){
    await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
    await page.getByRole('button',{name:'Central de dados',exact:true}).click();
  }else await page.getByRole('button',{name:'Central de dados',exact:true}).click();
}
async function expandCloudControls(page:Page) {
  await navigateBackup(page);
  await expect(page.getByRole('heading',{name:'Sincronização',exact:true})).toBeVisible();
}
test('Auth sintético: associação explícita, expiração offline, exportação I3 e logout bloqueiam sem apagar',async({page},info)=>{
  // This multi-stage scenario includes cold Vite transforms, two reloads, downloads and reauthentication.
  // Keep the individual UI assertions and security checks strict; allow a slower CI runner.
  test.setTimeout(90_000);
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(['error','warning'].includes(message.type()))errors.push(message.text());});
  await syntheticApp(page);
  expect(new URL(page.url()).pathname).toBe('/');await expect(page).toHaveTitle('NEXO Bank');
  await expect(page.getByRole('heading',{name:'Visão geral'})).toHaveCount(0);
  await page.getByRole('button',{name:'Entrar com Google',exact:true}).click();
  await expect(page.getByRole('button',{name:'Iniciar uma base vazia'})).toBeDisabled();
  await page.getByRole('checkbox',{name:/Conferi a conta/}).check();
  await page.getByRole('button',{name:'Iniciar uma base vazia'}).click();
  await expect(page.getByRole('heading',{name:'Visão geral'})).toBeVisible();
  await expandCloudControls(page);
  // Cloud status remains in the dedicated data center, not the top bar.
  const cloudStatus = page.getByRole('region',{name:'Sincronização',exact:true});
  await expect(cloudStatus).toBeVisible();
  await expect(cloudStatus).toContainText('Cópia local ativa');
  await expect(cloudStatus.getByRole('button',{name:'Atualizar status da nuvem'})).toBeEnabled();
  await expect(page.locator('.topbar .device-status')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Sincronizar agora'})).toHaveCount(0);
  const homeNav=page.getByRole('navigation',{name:(page.viewportSize()?.width??1280)<761?'Navegação móvel':'Navegação principal'});
  await homeNav.getByRole('button',{name:'Início',exact:true}).click();
  // Hold the transport offline: a financial write must stay pending while
  // authentication remains valid and the foreground timer is enabled.
  await page.evaluate(()=>localStorage.setItem('synthetic-transport-offline','yes'));
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta sintética de sessão');
  await page.getByRole('dialog').getByRole('button',{name:'Criar conta',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Nova conta'})).toHaveCount(0);
  await page.evaluate(async()=>{const path='/tests/auth-browser-entry.tsx';await (await import(/* @vite-ignore */path) as typeof import('../auth-browser-entry')).expireAndDisconnect();});
  await expandCloudControls(page);
  await expect(page.getByRole('region',{name:'Sincronização'}).getByText('Acesso offline',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Sincronizar agora'})).toBeDisabled();
  await page.reload({waitUntil:'domcontentloaded'});await expect(page.getByRole('heading',{name:'Visão geral'})).toBeVisible();await openFullReport(page);
  await expect(page.getByRole('region',{name:'Contas',exact:true}).getByText('Conta sintética de sessão',{exact:true})).toBeVisible();
  await navigateBackup(page);
  await expect(page.getByRole('heading',{name:'Gerenciamento',exact:true})).toBeVisible();
  await expect(page.locator('.data-action--import > summary')).toBeVisible();
  await expect(page.locator('.data-action--test > summary')).toBeVisible();
  await expect(page.getByText('Nuvem e dispositivo',{exact:true})).toBeVisible();
  await expect(page.locator('vite-error-overlay')).toHaveCount(0);
  await page.screenshot({path:join(tmpdir(),`atlas-i3-backup-safety-${info.project.name}.png`),fullPage:false});
  const download=page.waitForEvent('download');await (page.locator('.data-action--export:not([open]) > summary').count().then(async count=>{if(count)await page.locator('.data-action--export > summary').click();}).then(()=>page.getByRole('button',{name:'Baixar backup'}).click()));
  await download;if((page.viewportSize()?.width??1280)<761)await page.getByRole('dialog').getByRole('button',{name:'Fechar',exact:true}).click();
  const json=readFileSync((await (await download).path())!,'utf8');const backup=JSON.parse(json);
  expect(backup).toMatchObject({format:'atlas-financeiro-sync-backup',meta:{cursor:'1',binding:'active'}});
  expect(backup.pending).toHaveLength(1);expect(backup.receipts).toHaveLength(1);
  const snapshot=await page.evaluate(async()=>{const path='/tests/auth-browser-entry.tsx';return (await import(/* @vite-ignore */path) as typeof import('../auth-browser-entry')).inspect();});
  expect(backup.serverId).toBe('synthetic-browser');expect(backup.pending).toEqual(snapshot.pending);
  expect(backup.receipts).toEqual(snapshot.receipts);expect(backup.meta).toEqual(snapshot.meta);
  expect(backup.confirmed.accounts).toEqual([]);
  expect(backup.projection.accounts).toEqual(snapshot.projection!.accounts);
  expect(backup.pending[0].envelope.operation.payload.accounts).toEqual(backup.projection.accounts);
  expect(json).not.toMatch(/access_token|refresh_token|provider_token/);
  await expect(page.getByLabel('Arquivo JSON de I2')).toHaveCount(0);
  await expandCloudControls(page);
  await (page.locator('.data-action--session:not([open]) > summary').count().then(async count=>{if(count)await page.locator('.data-action--session > summary').click();}).then(()=>page.getByRole('button',{name:'Sair e bloquear',exact:true}).click()));
  await expect(page.getByRole('button',{name:'Entrar com Google',exact:true})).toBeVisible();
  await expect(page.getByText('Conta sintética de sessão',{exact:true})).toHaveCount(0);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await page.screenshot({path:join(tmpdir(),`atlas-i3-locked-${info.project.name}.png`),fullPage:true});
  await page.reload({waitUntil:'domcontentloaded'});await expect(page.getByRole('button',{name:'Entrar com Google',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Visão geral'})).toHaveCount(0);
  await page.evaluate(()=>localStorage.removeItem('synthetic-offline'));
  await page.getByRole('button',{name:'Entrar com Google',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Visão geral'})).toBeVisible();await openFullReport(page);
  await expect(page.getByRole('region',{name:'Contas',exact:true}).getByText('Conta sintética de sessão',{exact:true})).toBeVisible();
  await navigateBackup(page);
  const repeatedDownload=page.waitForEvent('download');await (page.locator('.data-action--export:not([open]) > summary').count().then(async count=>{if(count)await page.locator('.data-action--export > summary').click();}).then(()=>page.getByRole('button',{name:'Baixar backup'}).click()));
  await repeatedDownload;if((page.viewportSize()?.width??1280)<761)await page.getByRole('dialog').getByRole('button',{name:'Fechar',exact:true}).click();
  const {exportedAt:_later,...reopenedCopy}=JSON.parse(readFileSync((await (await repeatedDownload).path())!,'utf8'));
  const {exportedAt:_earlier,...initialCopy}=backup;expect(reopenedCopy).toEqual(initialCopy);
  await page.evaluate(()=>localStorage.removeItem('synthetic-transport-offline'));
  await expandCloudControls(page);
  await page.getByRole('button',{name:'Sincronizar agora'}).click();
  await expect(page.getByRole('region',{name:'Sincronização',exact:true})).toContainText('Alterações confirmadas');
  await expect(page.getByRole('button',{name:'Sincronizar agora'})).toHaveCount(0);
  const confirmed=await page.evaluate(async()=>{const path='/tests/auth-browser-entry.tsx';return (await import(/* @vite-ignore */path) as typeof import('../auth-browser-entry')).inspect();});
  expect(confirmed.pending).toEqual([]);expect(confirmed.meta?.cursor).toBe('2');
  expect(confirmed.confirmed?.accounts).toEqual(backup.projection.accounts);
  await page.screenshot({path:join(tmpdir(),`atlas-i3-session-${info.project.name}.png`),fullPage:true});
  expect(errors).toEqual([]);
});

test('logout na segunda aba remove a visão da primeira sem apagar o namespace',async({page,context})=>{
  await syntheticApp(page);await page.getByRole('button',{name:'Entrar com Google',exact:true}).click();
  await page.getByRole('checkbox',{name:/Conferi a conta/}).check();await page.getByRole('button',{name:'Iniciar uma base vazia'}).click();
  await expect(page.getByRole('heading',{name:'Visão geral'})).toBeVisible();
  const second=await context.newPage();await second.route('**/src/main.tsx',route=>route.fulfill({contentType:'application/javascript',body:"import '/tests/auth-browser-entry.tsx';"}));
  await second.goto('/');await expect(second.getByRole('heading',{name:'Visão geral'})).toBeVisible();
  await expandCloudControls(second);
  await (second.locator('.data-action--session:not([open]) > summary').count().then(async count=>{if(count)await second.locator('.data-action--session > summary').click();}).then(()=>second.getByRole('button',{name:'Sair e bloquear',exact:true}).click()));
  await expect(page.getByRole('button',{name:'Entrar com Google',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Visão geral'})).toHaveCount(0);
  const names=await page.evaluate(async()=> (await indexedDB.databases()).map(db=>db.name));
  expect(names.some(name=>name?.startsWith('atlas-financeiro:sync:v1:synthetic-browser:'))).toBe(true);
});

test('perda do IndexedDB: arquivo I3 recupera pendência em perfil vazio e sincroniza uma vez',async({page,context})=>{
  await syntheticApp(page);await page.getByRole('button',{name:'Entrar com Google',exact:true}).click();
  await page.getByRole('checkbox',{name:/Conferi a conta/}).check();await page.getByRole('button',{name:'Iniciar uma base vazia'}).click();
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta a recuperar');
  await page.getByRole('dialog').getByRole('button',{name:'Criar conta',exact:true}).click();
  await openFullReport(page);await expect(page.getByRole('region',{name:'Contas',exact:true}).getByText('Conta a recuperar',{exact:true})).toBeVisible();await navigateBackup(page);
  const download=page.waitForEvent('download');await (page.locator('.data-action--export:not([open]) > summary').count().then(async count=>{if(count)await page.locator('.data-action--export > summary').click();}).then(()=>page.getByRole('button',{name:'Baixar backup'}).click()));
  await download;if((page.viewportSize()?.width??1280)<761)await page.getByRole('dialog').getByRole('button',{name:'Fechar',exact:true}).click();
  const json=readFileSync((await (await download).path())!,'utf8');const original=JSON.parse(json);
  const browser=context.browser()!;const fresh=await browser.newContext({viewport:page.viewportSize()!});
  try {
    const target=await fresh.newPage();const errors:string[]=[];target.on('pageerror',error=>errors.push(error.message));
    await syntheticApp(target);
    // Preserve only the synthetic SERVER snapshot, never local access/IndexedDB.
    const remote=await page.evaluate(()=>localStorage.getItem('synthetic-remote-batches'));
    await target.evaluate(value=>localStorage.setItem('synthetic-remote-batches',value!),remote);
    await target.getByRole('button',{name:'Entrar com Google',exact:true}).click();
    await expect(target.getByRole('heading',{name:'Recuperar cópia de sincronização I3'})).toBeVisible();
    await target.getByLabel('Arquivo JSON de I3').setInputFiles({name:'synthetic-i3.json',mimeType:'application/json',buffer:Buffer.from(json)});
    await target.getByRole('checkbox',{name:/Conferi a cópia/}).check();await target.getByRole('button',{name:'Recuperar cópia I3',exact:true}).click();
    await expect(target.getByRole('heading',{name:'Visão geral'})).toBeVisible();await openFullReport(target);
    await expect(target.getByRole('region',{name:'Contas',exact:true}).getByText('Conta a recuperar',{exact:true})).toBeVisible();await target.reload();
    await openFullReport(target);
    await expect(target.getByRole('region',{name:'Contas',exact:true}).getByText('Conta a recuperar',{exact:true})).toBeVisible();
    const state=await target.evaluate(async()=>{const path='/tests/auth-browser-entry.tsx';return (await import(/* @vite-ignore */path) as typeof import('../auth-browser-entry')).inspect();});
    expect(state.pending).toEqual(original.pending);expect(state.meta).toEqual(original.meta);
    await expandCloudControls(target);
    // Foreground synchronization may finish before the user can click. The action
    // is deliberately hidden once there is nothing left to send.
    const synchronize = target.getByRole('button', {name:'Sincronizar agora'});
    if (await synchronize.isVisible()) {
      try { await synchronize.click({timeout:2000}); } catch { /* The automatic sync may have hidden it. */ }
    }
    await expect.poll(async () => (await target.evaluate(async () => {
      const path = '/tests/auth-browser-entry.tsx';
      return (await import(/* @vite-ignore */path) as typeof import('../auth-browser-entry')).inspect();
    })).pending?.length ?? -1).toBe(0);
    await expect(synchronize).toHaveCount(0);
    const after=await target.evaluate(async()=>{const path='/tests/auth-browser-entry.tsx';return (await import(/* @vite-ignore */path) as typeof import('../auth-browser-entry')).inspect();});
    expect(after.pending).toEqual([]);expect(after.confirmed!.accounts).toHaveLength(1);
    expect(after.meta!.cursor).toBe('2');expect(errors).toEqual([]);
    await target.screenshot({path:join(tmpdir(),`atlas-recovery-${process.pid}-${page.viewportSize()!.width}.png`),fullPage:true});
  } finally {await fresh.close();}
});
