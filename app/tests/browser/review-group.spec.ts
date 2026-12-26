import {expect,test} from '@playwright/test';

test('no celular, ver o grupo leva a tela até os lançamentos do grupo',async({page},info)=>{
  test.skip(info.project.name!=='mobile-edge','Fluxo do celular');
  await page.goto('/');
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta sintética grupo');
  await page.getByRole('button',{name:'Criar conta'}).click();
  for(const description of ['Loja A','Loja A','Loja B','Loja C','Loja D']){
    await page.getByRole('button',{name:'Novo lançamento'}).last().click();
    const form=page.getByRole('dialog');
    await form.getByLabel('Valor em reais').fill('10,00');
    await form.getByLabel(/Descrição/).fill(description);
    await form.getByRole('button',{name:/^Salvar (lançamento|despesa|receita|transferência|previsão)$/}).click();
    await expect(form).toHaveCount(0);
  }
  await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Gastos',exact:true}).click();
  await page.getByRole('button',{name:/gastos sem categoria/}).click();
  await expect(page.getByRole('heading',{name:'Arrumar categorias'})).toBeVisible();
  await page.getByRole('button',{name:'Ver os 2'}).click();
  await expect(page.getByText('Grupo em revisão')).toBeInViewport();
  await expect(page.locator('.nx-item')).toHaveCount(2);
  await expect(page.locator('.nx-item').first()).toBeInViewport();
});
