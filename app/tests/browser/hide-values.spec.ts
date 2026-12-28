import {expect,test} from '@playwright/test';

test('o olhinho esconde os valores nas telas, lembra a escolha e mostra de novo',async({page},info)=>{
  test.skip(info.project.name!=='mobile-edge','Fluxo do celular');
  await page.addInitScript(()=>localStorage.setItem('nexo.bank.entrance-off','1'));
  await page.goto('/');
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta sintética olhinho');
  await page.getByPlaceholder('R$ 0,00').fill('1.234,00');
  await page.getByRole('button',{name:'Criar conta'}).click();
  await page.getByRole('button',{name:'Novo lançamento'}).last().click();
  const form=page.getByRole('dialog');
  await form.getByLabel('Valor em reais').fill('56,78');
  await form.getByLabel(/Descrição/).fill('Compra sintética');
  await form.getByRole('button',{name:'Salvar lançamento'}).click();
  await expect(form).toHaveCount(0);
  const numbers=/R\$\s?\d/;
  await page.getByRole('button',{name:'Esconder valores'}).click();
  await expect(page.locator('.workspace')).not.toContainText(numbers);
  const nav=page.getByRole('navigation',{name:'Navegação móvel'});
  for(const name of ['Gastos','Limites','Mais','Início']){
    await nav.getByRole('button',{name,exact:true}).click();
    await expect(page.locator('.workspace')).not.toContainText(numbers);
  }
  await page.reload();
  await expect(page.getByRole('button',{name:'Mostrar valores'})).toBeVisible();
  await expect(page.locator('.workspace')).toContainText('R$ •••••');
  await expect(page.locator('.workspace')).not.toContainText(numbers);
  await page.getByRole('button',{name:'Mostrar valores'}).click();
  await expect(page.locator('.workspace')).toContainText(numbers);
});
