import {expect,test} from '@playwright/test';
test('mostra cartões do banco automaticamente e preserva cadastro manual',async({page})=>{
 await page.route('**/src/main.tsx',route=>route.fulfill({contentType:'application/javascript',body:"import '/tests/auth-browser-entry.tsx';"}));
 await page.goto('/?cards=1');
 await page.getByRole('button',{name:'Entrar com Google',exact:true}).click();
 await page.getByRole('checkbox',{name:/Conferi a conta/}).check();
 await page.getByRole('button',{name:'Iniciar uma base vazia'}).click();
 await expect(page.getByRole('heading',{name:'Visão geral'})).toBeVisible();
 if((page.viewportSize()?.width??1280)<761){await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();await page.locator('.more-menu > button').filter({hasText:'Planejamento'}).click();}
 else await page.getByRole('button',{name:'Planejamento',exact:true}).click();
 await page.getByRole('tab',{name:'Crédito',exact:true}).click();
 await page.getByRole('tab',{name:'Cartões',exact:true}).click();
 const panel=page.getByRole('region',{name:'Cartões conectados ao banco'});
 await expect(panel.getByText('Cartão sintético conectado',{exact:true})).toBeVisible();
 await expect(panel.getByText('R$ 749,81',{exact:true})).toBeVisible();
 await expect(panel.getByText('Não informado',{exact:true})).toBeVisible();
 if((page.viewportSize()?.width??1280)<761){
  for(const name of ['Faturas','Compras','Ajustar'])await expect(panel.getByRole('button',{name,exact:true})).toBeVisible();
  await panel.getByRole('button',{name:'Compras',exact:true}).click();
  await expect(panel.getByRole('button',{name:'Compras',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.getByText('Cartões e dívidas que eu cadastrei').click();
 }
 await expect(page.getByRole('button',{name:'Novo cartão',exact:true})).toBeEnabled();
 await expect(page.getByText('Nenhum cartão manual cadastrado.',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
