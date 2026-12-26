import {expect,test} from '@playwright/test';

test('ao memorizar um padrão, pergunta se muda os anteriores iguais',async({page},info)=>{
  test.skip(info.project.name!=='mobile-edge','Fluxo do celular');
  await page.goto('/');
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta sintética padrão');
  await page.getByRole('button',{name:'Criar conta'}).click();
  const nav=page.getByRole('navigation',{name:'Navegação móvel'});
  await nav.getByRole('button',{name:'Mais',exact:true}).click();
  await page.locator('button:visible',{hasText:'Categorias'}).first().click();
  await page.getByRole('button',{name:'Nova categoria'}).click();
  await page.getByLabel('Nome').fill('Categoria do padrão');
  await page.getByRole('dialog').getByRole('button',{name:'Criar categoria'}).click();
  for(const description of ['Compra no débito|Loja Sintética','Compra no débito|Loja Sintética','Pagamento de fatura']){
    await page.getByRole('button',{name:'Novo lançamento'}).last().click();
    const form=page.getByRole('dialog');
    await form.getByLabel('Valor em reais').fill('10,00');
    await form.getByLabel(/Descrição/).fill(description);
    await form.getByRole('button',{name:/^Salvar (lançamento|despesa|receita|transferência|previsão)$/}).click();
    await expect(form).toHaveCount(0);
  }
  await nav.getByRole('button',{name:'Gastos',exact:true}).click();
  await expect(page.getByRole('button',{name:/2 gastos sem categoria/})).toBeVisible();
  await expect(page.locator('.nx-item',{hasText:'Pagamento de fatura'})).not.toContainText('Sem categoria');
  await page.locator('.nx-item',{hasText:'Loja Sintética'}).first().click();
  await page.getByRole('button',{name:'Alterar categoria'}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('button',{name:'Categoria do padrão'}).click();
  await dialog.getByRole('switch',{name:'Lembrar desta loja'}).check();
  await dialog.getByRole('button',{name:'Salvar',exact:true}).click();
  const ask=page.getByRole('dialog',{name:'Mudar os anteriores?'});
  await ask.getByRole('button',{name:'Mudar também'}).click();
  await expect(ask).toHaveCount(0);
  await expect(page.locator('.nx-item',{hasText:'Categoria do padrão'})).toHaveCount(2);
});
