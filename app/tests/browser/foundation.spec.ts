import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('dashboard local renderiza, alterna tema e mantém o primeiro uso vazio', async ({ page }, testInfo) => {
  const errors: string[] = [];
  const remoteRequests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text());
  });
  page.on('request', (request) => {
    if (!new URL(request.url()).hostname.match(/^(127\.0\.0\.1|localhost)$/)) remoteRequests.push(request.url());
  });

  await page.goto('/');
  await expect(page).toHaveURL(new URL('/', testInfo.project.use.baseURL!).href);
  await expect(page).toHaveTitle('NEXO Bank');
  await expect(page.getByRole('heading', { level: 1, name: 'Visão geral' })).toBeVisible();
  await expect(page.locator('svg.balance-hero-symbol')).toHaveCount(1);
  await expect(page.locator('svg.balance-hero-symbol path')).toHaveAttribute('fill','currentColor');
  await expect(page.locator('.balance-hero-symbol')).toHaveText('');
  const mark = page.locator('img.brand-mark:visible').first();
  await expect(mark).toBeVisible();
  await expect.poll(() => mark.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /nexo-brand\.svg$/);
  await expect(page.getByText('Comece criando sua primeira conta')).toBeVisible();
  await expect(page.getByText('R$ 0,00').first()).toBeVisible();
  await expect(page.locator('vite-error-overlay')).toHaveCount(0);
  await expect(page.locator('.app-shell')).toHaveAttribute('data-theme','dark');
  await page.getByRole('button', { name: 'Usar tema claro' }).click();
  await expect(page.getByRole('button', { name: 'Usar tema escuro' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Usar tema escuro' }).click();
  await expect(page.getByRole('button', { name: 'Usar tema claro' })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: join(tmpdir(), `atlas-financeiro-${testInfo.project.name}.png`), fullPage: true });
  expect(errors).toEqual([]);
  expect(remoteRequests).toEqual([]);
});

test('modo local preservado e nuvem acessível apenas por escolha explícita',async({page},testInfo)=>{
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Visão geral'})).toBeVisible();
  if(testInfo.project.name==='mobile-edge'){
    await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
    await page.getByRole('button',{name:'Central de dados',exact:true}).click();
  }else{
    const cloud=page.getByRole('button',{name:'Central de dados',exact:true});
    await expect(cloud).toContainText('Dados neste dispositivo');
    await expect(page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Central de dados',exact:true})).toHaveCount(0);
    await cloud.click();
  }
  await expect(page.getByRole('heading',{name:'Central de dados',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'NEXO Bank'})).toHaveCount(0);
});

test('aba Bancos aparece e funciona na navegação móvel sem perder Ajustes',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='mobile-edge','Somente interface móvel');
  await page.goto('/');
  const nav=page.getByRole('navigation',{name:'Navegação móvel'});
  const more=nav.getByRole('button',{name:'Mais',exact:true});
  await expect(more).toBeVisible();
  await expect(nav.getByRole('button')).toHaveText(['Início','Gastos','Adicionar','Limites','Mais']);
  await more.click();
  await page.locator('.more-menu').getByRole('button',{name:'Bancos',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Bancos conectados'})).toBeVisible();
  await more.click();
  await page.getByRole('button',{name:'Central de dados',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Sincronização',exact:true})).toBeVisible();
  await expect(page.locator('.cloud-hub')).toContainText('Dados locais preservados');
  await expect(page.locator('.cloud-hub').getByRole('link',{name:'Abrir configuração da nuvem (I3)'})).toBeVisible();
  await nav.getByRole('button',{name:'Limites',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Orçamento mensal'})).toBeVisible();
  await expect(nav.getByRole('button',{name:'Limites',exact:true})).toHaveAttribute('aria-current','page');
  const noHorizontalOverflow=await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth);
  expect(noHorizontalOverflow).toBe(true);
});

test('documentos, cópias privadas e Git não são servidos', async ({ request }) => {
  const originals = ['00_COMECE_AQUI.md', 'PROMPT_CODEX.md', 'REQUISITOS_ATLAS.md', 'REFERENCIAS_E_DECISOES.md'];
  const workspace = fileURLToPath(new URL('../../..', import.meta.url)).replaceAll('\\', '/').replace(/\/$/, '');
  const paths = [
    ...originals.flatMap((filename) => [`/${filename}`, `/@fs/${workspace}/${filename}`, `/%52EQUISITOS_ATLAS.md?original=${filename}`]),
    '/.private/originais/2026-10-24-incremento-1/manifest.json',
    `/.git/config`,
    '/.env',
    '/@fs/' + workspace + '/.private/originais/2026-10-24-incremento-1/manifest.json',
  ];
  for (const path of paths) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    expect(await response.text()).toBe('Não encontrado');
  }
  expect((await request.get(`/@fs/${workspace}/.gitignore`)).status()).toBe(403);
  const manifest = await request.get('/manifest.webmanifest');
  expect(manifest.status()).toBe(200);
  expect(await manifest.json()).toMatchObject({ name: 'NEXO Bank', display: 'standalone' });
});


test('campo de data usa calendário compartilhado sem perder entrada ISO e retorno de foco',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Criar minha primeira conta'}).click();await page.getByLabel('Nome da conta').fill('Conta calendário');await page.getByPlaceholder('R$ 0,00').fill('100,00');await page.getByRole('button',{name:'Criar conta'}).click();
 await page.getByRole('button',{name:'Novo lançamento',exact:true}).last().click();const dialog=page.getByRole('dialog');await dialog.getByLabel('Valor em reais').waitFor();const tile=dialog.locator('.nx-date-tile');if(await tile.count())await tile.click();const input=dialog.locator('input[type=date]').first();const field=input.locator('../..');const trigger=field.getByRole('button',{name:'Abrir calendário'});await trigger.click();const panel=field.getByRole('group',{name:'Calendário de data'});await expect(panel).toBeVisible();const chosen=panel.locator('[data-chart-date]:not(:disabled)').first();const value=await chosen.getAttribute('data-chart-date');if(!value)throw Error('Data ausente');await chosen.click();await expect(input).toHaveValue(value);await expect(trigger).toBeFocused();await expect(panel).toHaveCount(0);await trigger.click();await page.keyboard.press('Escape');await expect(dialog).toBeVisible();await expect(trigger).toBeFocused();await expect(panel).toHaveCount(0);
});
