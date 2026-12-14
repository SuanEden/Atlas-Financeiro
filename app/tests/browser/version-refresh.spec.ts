import {expect,test} from '@playwright/test';
test('versão recarrega a aplicação sem perder a base de teste ou abrir compartilhamento',async({page})=>{
 await page.goto('/?test=1');
 await expect(page.getByRole('heading',{name:'Visão geral'})).toBeVisible();
 await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
 await page.getByLabel('Nome da conta').fill('Conta fictícia refresh');
 await page.getByPlaceholder('R$ 0,00').fill('123,45');
 await page.getByRole('button',{name:'Criar conta'}).click();
 await expect(page.getByText('R$ 123,45').first()).toBeVisible();
 const owner=await page.evaluate(()=>localStorage.getItem('atlas-financeiro:test-owner:v1'));
 const version=page.getByRole('button',{name:'Atualizar versão do NEXO Bank',exact:true});
 await expect(version).toBeEnabled();
 await Promise.all([page.waitForURL(url=>url.searchParams.has('atlas-refresh')),version.click()]);
 await expect(page.getByRole('heading',{name:'Visão geral'})).toBeVisible();
 await expect(page.getByText('R$ 123,45').first()).toBeVisible();
 expect(new URL(page.url()).searchParams.get('test')).toBe('1');
 expect(await page.evaluate(()=>localStorage.getItem('atlas-financeiro:test-owner:v1'))).toBe(owner);
 await expect(page.getByRole('dialog',{name:'Compartilhar'})).toHaveCount(0);
 await page.getByRole('button',{name:'Compartilhar NEXO Bank',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'Compartilhar'})).toBeVisible();
});
test('atualização sem rede preserva a página e apresenta aviso',async({page})=>{
 await page.goto('/?test=1');
 const version=page.getByRole('button',{name:'Atualizar versão do NEXO Bank',exact:true});
 await expect(version).toBeVisible();
 await expect(version).toBeEnabled();
 const previous=page.url();
 // The workspace must be mounted before disconnecting the Vite dev server.
 // Emulate the browser's offline flag independently of the HMR websocket.
 await page.evaluate(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false}));
 await version.click();
 await expect(page.getByRole('alert')).toContainText('Sem conexão');
 expect(page.url()).toBe(previous);
 await expect(page.getByRole('heading',{name:'Visão geral'})).toBeVisible();
 await page.evaluate(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true}));
 // Also exercise actual request failure while the browser believes it is online.
 await page.route(url=>url.searchParams.has('atlas-refresh'),route=>route.abort('internetdisconnected'));
 await version.click();
 await expect(page.getByRole('alert')).toContainText('Não foi possível consultar a versão');
 expect(page.url()).toBe(previous);
 await expect(version).toBeEnabled();
});

test('título da aba sem versão, controle de atualização preservado',async({page})=>{
 await page.goto('/');
 await expect(page).toHaveTitle('NEXO Bank');
 await expect(page.locator('meta[name="atlas-release-version"]')).toHaveAttribute('content',/^\d+\.\d+\.\d+$/);
 await expect(page.getByRole('button',{name:'Atualizar versão do NEXO Bank',exact:true})).toBeVisible();
});
