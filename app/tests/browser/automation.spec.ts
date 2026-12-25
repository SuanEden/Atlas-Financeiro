import {expect,test} from '@playwright/test';
test('gasto em restaurante é classificado sozinho em Alimentação',async({page},testInfo)=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta de exemplo');
  await page.getByPlaceholder('R$ 0,00').fill('500,00');
  await page.getByRole('button',{name:'Criar conta'}).click();
  if(testInfo.project.name==='mobile-edge')await page.getByRole('button',{name:'Mais',exact:true}).click();
  await page.getByRole('button',{name:'Categorias',exact:true}).click();
  await page.getByRole('button',{name:'Nova categoria'}).click();
  await page.getByLabel('Nome').fill('Alimentação');
  await page.getByRole('dialog').getByRole('button',{name:'Criar categoria'}).click();
  await page.getByRole('button',{name:'Novo lançamento'}).last().click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('Valor em reais').fill('42,00');
  await dialog.getByLabel(/Descrição/).fill('Restaurante Bom Prato');
  await dialog.getByRole('button',{name:'Salvar lançamento'}).click();
  await page.getByRole('navigation',{name:testInfo.project.name==='mobile-edge'?'Navegação móvel':'Navegação principal'}).getByRole('button',{name:'Início',exact:true}).click();
  await expect(page.locator('.automation-note')).toContainText('1 gasto(s) classificado(s)');
  if(testInfo.project.name==='mobile-edge')await expect(page.locator('.mobile-home')).toContainText('Alimentação');
});

test('Pix entre contas próprias não vira gasto nem receita e pode ser desfeito',async({page},testInfo)=>{
  const phone=testInfo.project.name==='mobile-edge';
  const nav=()=>page.getByRole('navigation',{name:phone?'Navegação móvel':'Navegação principal'});
  await page.goto('/');
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Banco Um');
  await page.getByPlaceholder('R$ 0,00').fill('500,00');
  await page.getByRole('button',{name:'Criar conta'}).click();
  if(phone)await nav().getByRole('button',{name:'Mais',exact:true}).click();
  await page.getByRole('button',{name:'Contas',exact:true}).first().click();
  await page.getByRole('button',{name:'Nova conta'}).first().click();
  await page.getByLabel('Nome da conta').fill('Banco Dois');
  await page.getByPlaceholder('R$ 0,00').fill('100,00');
  await page.getByRole('button',{name:'Criar conta'}).click();
  const add=async(type:string,account:string)=>{
    await page.getByRole('button',{name:'Novo lançamento'}).last().click();
    const dialog=page.getByRole('dialog');
    await dialog.getByRole('button',{name:type,exact:true}).click();
    await dialog.getByLabel('Valor em reais').fill('50,00');
    await dialog.getByLabel(/Descrição/).fill('Pix transferência');
    await dialog.getByRole('combobox',{name:'Conta',exact:true}).selectOption({label:account});
    await dialog.getByRole('button',{name:'Salvar lançamento'}).click();
    await expect(dialog).toBeHidden();
  };
  await add('Despesa','Banco Um');
  await add('Receita','Banco Dois');
  await nav().getByRole('button',{name:'Início',exact:true}).click();
  await expect(page.locator('.automation-note')).toContainText('1 transferência(s) entre suas contas');
  await nav().getByRole('button',{name:/Movimentações|Extrato/}).click();
  await expect(page.getByText('Entre suas contas').first()).toBeVisible();
  await page.screenshot({path:testInfo.outputPath('transferencia.png'),fullPage:true});
  if(process.env.SHOT){await page.getByText('Entre suas contas').first().evaluate(el=>el.closest('article')!.scrollIntoView({block:'start'}));await page.evaluate(()=>window.scrollBy(0,-90));await page.waitForTimeout(900);await page.screenshot({path:process.env.SHOT+'-'+testInfo.project.name+'.png'});};
  await page.getByRole('button',{name:'Não é transferência'}).first().click();
  await expect(page.getByRole('button',{name:'Não é transferência'})).toHaveCount(0);
});

test('pagamento com o nome da conta fixa dá baixa nela e pode ser desfeito',async({page},testInfo)=>{
  const phone=testInfo.project.name==='mobile-edge';
  const nav=()=>page.getByRole('navigation',{name:phone?'Navegação móvel':'Navegação principal'});
  await page.goto('/');
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta de exemplo');
  await page.getByPlaceholder('R$ 0,00').fill('500,00');
  await page.getByRole('button',{name:'Criar conta'}).click();
  const add=async(description:string,recurring:boolean)=>{
    await page.getByRole('button',{name:'Novo lançamento'}).last().click();
    const dialog=page.getByRole('dialog');
    await dialog.getByLabel('Valor em reais').fill('99,90');
    await dialog.getByLabel(/Descrição/).fill(description);
    if(recurring){
      await dialog.locator('summary').click();
      await dialog.getByRole('combobox',{name:'Status'}).selectOption('planned');
      await dialog.getByLabel('Repetir mensalmente').check();
    }
    await dialog.getByRole('button',{name:/^Salvar/}).click();
    await expect(dialog).toBeHidden();
  };
  await add('Internet',true);
  await add('Pagamento Internet Fibra',false);
  await nav().getByRole('button',{name:'Início',exact:true}).click();
  await expect(page.locator('.automation-note')).toContainText('1 conta(s) fixa(s) baixada(s)');
  await nav().getByRole('button',{name:/Movimentações|Extrato/}).click();
  await expect(page.getByText('Conta fixa paga').first()).toBeVisible();
  if(process.env.SHOT){await page.getByText('Conta fixa paga').first().evaluate(el=>el.closest('article')!.scrollIntoView({block:'start'}));await page.evaluate(()=>window.scrollBy(0,-90));await page.waitForTimeout(900);await page.screenshot({path:process.env.SHOT+'-'+testInfo.project.name+'.png'});}
  await page.getByRole('button',{name:'Não é essa conta'}).click();
  await expect(page.getByRole('button',{name:'Não é essa conta'})).toHaveCount(0);
});
