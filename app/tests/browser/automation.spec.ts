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
  await dialog.getByRole('button',{name:/^Salvar (lançamento|despesa|receita|transferência|previsão)$/}).click();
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
    await dialog.getByRole('button',{name:/^Salvar (lançamento|despesa|receita|transferência|previsão)$/}).click();
    await expect(dialog).toBeHidden();
  };
  await add('Despesa','Banco Um');
  await add('Receita','Banco Dois');
  await nav().getByRole('button',{name:'Início',exact:true}).click();
  await expect(page.locator('.automation-note')).toContainText('1 transferência(s) entre suas contas');
  await nav().getByRole('button',{name:/Movimentações|Gastos/}).click();
  await expect(page.getByText('Entre suas contas').first()).toBeVisible();
  await page.screenshot({path:testInfo.outputPath('transferencia.png'),fullPage:true});
  if(process.env.SHOT){await page.getByText('Entre suas contas').first().evaluate(el=>el.closest('article')!.scrollIntoView({block:'start'}));await page.evaluate(()=>window.scrollBy(0,-90));await page.waitForTimeout(900);await page.screenshot({path:process.env.SHOT+'-'+testInfo.project.name+'.png'});};
  if(testInfo.project.name==='mobile-edge')await page.locator('.nx-item',{hasText:'Entre suas contas'}).first().click();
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
  await nav().getByRole('button',{name:/Movimentações|Gastos/}).click();
  await expect(page.getByText('Conta fixa paga').first()).toBeVisible();
  if(process.env.SHOT){await page.getByText('Conta fixa paga').first().evaluate(el=>el.closest('article')!.scrollIntoView({block:'start'}));await page.evaluate(()=>window.scrollBy(0,-90));await page.waitForTimeout(900);await page.screenshot({path:process.env.SHOT+'-'+testInfo.project.name+'.png'});}
  if(testInfo.project.name==='mobile-edge')await page.locator('.nx-item',{hasText:'Conta fixa paga'}).first().click();
  await page.getByRole('button',{name:'Não é essa conta'}).click();
  await expect(page.getByRole('button',{name:'Não é essa conta'})).toHaveCount(0);
});

test('avisa quando uma categoria gasta bem mais que no mês passado',async({page},testInfo)=>{
  const phone=testInfo.project.name==='mobile-edge';
  await page.clock.setFixedTime(new Date('2026-11-10T12:00:00'));
  await page.goto('/');
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta de exemplo');
  await page.getByPlaceholder('R$ 0,00').fill('5000,00');
  await page.getByRole('button',{name:'Criar conta'}).click();
  if(phone)await page.getByRole('button',{name:'Mais',exact:true}).click();
  await page.getByRole('button',{name:'Categorias',exact:true}).click();
  await page.getByRole('button',{name:'Nova categoria'}).click();
  await page.getByLabel('Nome').fill('Alimentação');
  await page.getByRole('dialog').getByRole('button',{name:'Criar categoria'}).click();
  const add=async(value:string)=>{
    await page.getByRole('button',{name:'Novo lançamento'}).last().click();
    const dialog=page.getByRole('dialog');
    await dialog.getByLabel('Valor em reais').fill(value);
    await dialog.getByLabel(/Descrição/).fill('Restaurante');
    {const chip=dialog.getByRole('group',{name:'Categoria'}).getByRole('button',{name:'Alimentação',exact:true});if(await chip.count())await chip.click();else await await dialog.getByRole('combobox',{name:'Categoria opcional'}).selectOption({label:'Alimentação'});}
    await dialog.getByRole('button',{name:/^Salvar (lançamento|despesa|receita|transferência|previsão)$/}).click();
    await expect(dialog).toBeHidden();
  };
  await add('200,00');
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00'));
  await page.reload();
  await page.getByRole('button',{name:'Novo lançamento'}).last().waitFor();
  await add('320,00');
  await page.getByRole('navigation',{name:phone?'Navegação móvel':'Navegação principal'}).getByRole('button',{name:'Início',exact:true}).click();
  await expect(page.locator('.spending-alert')).toContainText('Alimentação subiu 60%');
  if(process.env.SHOT){await page.waitForTimeout(900);await page.screenshot({path:process.env.SHOT+'-'+testInfo.project.name+'.png'});}
  await page.locator('.spending-alert').getByRole('button',{name:'Ver relatório do mês'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('mostra a assinatura cobrada em três meses seguidos',async({page},testInfo)=>{
  await page.clock.setFixedTime(new Date('2026-10-05T12:00:00'));
  await page.goto('/');
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta de exemplo');
  await page.getByPlaceholder('R$ 0,00').fill('5000,00');
  await page.getByRole('button',{name:'Criar conta'}).click();
  for(const date of ['2026-10-05','2026-11-05','2026-12-05']){
    await page.clock.setFixedTime(new Date(date+'T12:00:00'));
    /* fechar a janela volta um passo no histórico; recarregar no meio disso cancela o carregamento */
    await page.waitForFunction(()=>!(history.state as {nexoLayer?:boolean}|null)?.nexoLayer);
    await page.reload();
    await page.getByRole('button',{name:'Novo lançamento'}).last().click();
    const dialog=page.getByRole('dialog');
    await dialog.getByLabel('Valor em reais').fill('39,90');
    await dialog.getByLabel(/Descrição/).fill('Netflix');
    await dialog.getByRole('button',{name:/^Salvar (lançamento|despesa|receita|transferência|previsão)$/}).click();
    await expect(dialog).toBeHidden();
  }
  const card=page.locator('.subscriptions-card');
  await expect(card).toContainText('39,90 por mês');
  await card.locator('summary').click();
  await expect(card).toContainText('Netflix');
  if(process.env.SHOT){await card.evaluate(el=>el.scrollIntoView({block:'center'}));await page.waitForTimeout(900);await page.screenshot({path:process.env.SHOT+'-'+testInfo.project.name+'.png'});}
});

test('mostra na tela inicial a conta que vence nos próximos dias',async({page},testInfo)=>{
  await page.clock.setFixedTime(new Date('2026-12-07T12:00:00'));
  await page.goto('/');
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta de exemplo');
  await page.getByPlaceholder('R$ 0,00').fill('500,00');
  await page.getByRole('button',{name:'Criar conta'}).click();
  await page.getByRole('button',{name:'Novo lançamento'}).last().click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('Valor em reais').fill('99,90');
  await dialog.getByLabel(/Descrição/).fill('Internet');
  await dialog.locator('summary').click();
  await dialog.getByRole('combobox',{name:'Status'}).selectOption('planned');
  await dialog.getByLabel('Repetir mensalmente').check();
  const rules=dialog.getByText('Regras da repetição');
  if(await rules.count())await rules.click();
  await dialog.getByLabel(/Dia do vencimento/).fill('10');
  await dialog.getByRole('button',{name:/^Salvar (lançamento|despesa|receita|transferência|previsão)$/}).click();
  await expect(dialog).toBeHidden();
  const card=page.locator('.due-soon');
  await expect(card).toContainText('vence em 10/12');
  await expect(card.getByRole('link',{name:'Colocar na agenda: Internet'})).toHaveAttribute('href',/dates=20261210\/20261211/);
  if(process.env.SHOT){await page.waitForTimeout(900);await page.screenshot({path:process.env.SHOT+'-'+testInfo.project.name+'.png'});}
});
