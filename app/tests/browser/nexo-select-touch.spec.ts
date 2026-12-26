import {expect,test} from '@playwright/test';

test('no celular, tocar numa opção dentro de uma janela escolhe e mantém a escolha',async({page},info)=>{
  test.skip(info.project.name!=='mobile-edge','Somente toque');
  await page.goto('/');
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta sintética toque');
  await page.getByRole('button',{name:'Criar conta'}).click();
  await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
  await page.locator('button:visible',{hasText:'Categorias'}).first().click();
  await page.getByRole('button',{name:'Nova categoria'}).click();
  await page.getByLabel('Nome').fill('Categoria do toque');
  await page.getByRole('dialog').getByRole('button',{name:'Criar categoria'}).click();
  await page.getByRole('button',{name:'Novo lançamento'}).last().click();
  const dialog=page.getByRole('dialog');
  const select=dialog.locator('.nexo-select').filter({has:page.locator('option',{hasText:'Previsto / pendente'})});
  await dialog.locator('summary').first().tap();
  await select.locator('.nexo-select-trigger').tap();
  await page.locator('.nexo-select-option',{hasText:'Previsto / pendente'}).tap();
  await expect(select.locator('.nexo-select-trigger-text')).toHaveText('Previsto / pendente');
  await expect(page.locator('.nexo-select-popup')).toHaveCount(0);
});
