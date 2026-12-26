import { expect, test } from '@playwright/test';

test('planejamento reutiliza cartões, filtro de período e navegação do Atlas', async ({page}) => {
  await page.goto('/');
  const mobile=(page.viewportSize()?.width??1280)<761;
  if(mobile) await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
  await page.getByRole('button',{name:mobile?/Planejamento/:'Planejamento',exact:!mobile}).click();
  const view=page.getByRole('region',{name:'Planejamento financeiro'});
  await expect(view.getByRole('heading',{name:'Planejamento financeiro'})).toBeVisible();
  if(mobile){
    await view.getByRole('button',{name:/^Previsões e compromissos/}).click();
    const sheet=page.getByRole('dialog');
    await expect(sheet.locator('section[aria-labelledby=\'planning-summary-title\'] > .forecast-grid > div')).toHaveCount(6);
    await expect(sheet.locator('.upcoming-obligations .compact-empty')).toBeVisible();
    await sheet.getByRole('button',{name:'Fechar',exact:true}).click();
    for(const size of ['3','12']){
      await view.getByRole('button',{name:/^Período/}).click();
      await sheet.getByLabel('Horizonte',{exact:true}).selectOption(size);
      await sheet.getByRole('button',{name:'Pronto'}).click();
      await view.getByRole('button',{name:/^Saldo futuro/}).click();
      await expect(sheet.getByRole('region',{name:'Projeção mensal de caixa'}).locator('tbody tr')).toHaveCount(Number(size));
      await sheet.getByRole('button',{name:'Fechar',exact:true}).click();
    }
    await view.getByRole('button',{name:/^Relatório do mês/}).click();
    await expect(sheet.getByRole('region',{name:'Relatório financeiro mensal'})).toBeVisible();
    await sheet.getByRole('button',{name:'Fechar',exact:true}).click();
  }else{
  await expect(view.locator('#planning-panel-overview > section[aria-labelledby=\'planning-summary-title\'] > .forecast-grid > div')).toHaveCount(6);
  const period = view.getByRole('group', { name: 'Mês inicial do planejamento', exact: true });
  await expect(period.getByRole('combobox', { name: 'Mês inicial do planejamento — mês', exact: true })).toBeVisible();
  await expect(period.getByRole('combobox', { name: 'Mês inicial do planejamento — ano', exact: true })).toBeVisible();
  const projection=view.getByRole('region',{name:'Projeção mensal de caixa'});
  await expect(projection).toBeVisible();
  await view.getByLabel('Horizonte',{exact:true}).selectOption('3');
  await expect(projection.locator('tbody tr')).toHaveCount(3);
  await expect(view.locator('.nexo-analysis-hero')).toContainText('3 meses');
  await view.getByLabel('Horizonte',{exact:true}).selectOption('12');
  await expect(projection.locator('tbody tr')).toHaveCount(12);
  await expect(view.locator('.nexo-analysis-hero')).toContainText('12 meses');
  await expect(view.getByRole('region',{name:'Relatório financeiro mensal'})).toBeVisible();
  await expect(view.locator('.upcoming-obligations .compact-empty')).toBeVisible();
  await expect(view.locator('#planning-panel-overview > section[aria-labelledby=\'planning-summary-title\'] > .forecast-grid > div').first()).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  for(const [group,tab,heading] of [['Organização','Orçamentos','Orçamento mensal'],['Crédito','Dívidas','Gerenciamento de dívidas'],['Crédito','Cartões','Cartões e faturas'],['Organização','Metas e reservas','Metas financeiras'],['Compromissos','Recorrências','Recorrências planejadas'],['Compromissos','Despesas compartilhadas','Despesas compartilhadas']] as const){
    await view.getByRole('tab',{name:group,exact:true}).click();
    await view.getByRole('tab',{name:tab,exact:true}).click();
    await expect(view.locator('.planning-tab-panel').getByRole('heading',{name:heading,exact:true})).toBeVisible();
    await expect(view.getByRole('tab',{name:tab,exact:true})).toHaveAttribute('aria-selected','true');
    if(tab==='Dívidas'||tab==='Cartões'){
      const sheet=page.getByRole('dialog');
      if(mobile){await view.getByRole('button',{name:/^Período/}).click();await expect(sheet.getByLabel('Horizonte',{exact:true})).toHaveValue('12');await sheet.getByRole('button',{name:'Fechar',exact:true}).click();await view.getByRole('button',{name:/^Resumo d/}).click();}
      else await expect(view.getByLabel('Horizonte',{exact:true})).toHaveValue('12');
      await expect(view.getByText('Em aberto nos 12 meses selecionados',{exact:true})).toBeVisible();
      if(mobile)await sheet.getByRole('button',{name:'Fechar',exact:true}).click();
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
  await view.getByRole('tab',{name:'Visão geral',exact:true}).click();
  if(mobile)await view.getByRole('button',{name:/^Previsões e compromissos/}).click();
  await page.getByRole('button',{name:'Ver movimentações',exact:true}).click();
  await expect(view).toHaveCount(0);
});


test('recorrência mensal sem vencimento entra na previsão sem gravar no caixa',async({page})=>{
 await page.setViewportSize({width:1280,height:900});await page.goto('/');
 const nav=page.getByRole('navigation',{name:'Navegação principal'});
 await nav.getByRole('button',{name:'Planejamento',exact:true}).click();
 const view=page.getByRole('region',{name:'Planejamento financeiro'});
 await view.getByRole('tab',{name:'Compromissos',exact:true}).click();
 await view.getByRole('tab',{name:'Recorrências',exact:true}).click();
 await view.getByLabel('Descrição',{exact:true}).fill('Serviço mensal sintético');
 await view.getByLabel('Valor (opcional)',{exact:true}).fill('23,45');
 await view.getByRole('button',{name:'Salvar rascunho'}).click();
 const row=view.locator('.nexo-recurrence-record').filter({hasText:'Serviço mensal sintético'});
 await expect(row).toBeVisible();await row.locator('select').selectOption('active');
 await expect(row.locator('.nexo-analysis-tag')).toHaveText('Confirmada');
 await expect(row.locator('.nexo-recurrence-detail')).toContainText('140,70');
 await expect(row.locator('select')).toHaveValue('active');
 await view.getByRole('tab',{name:'Visão geral',exact:true}).click();
 const summary=view.getByRole('region',{name:'Cadastros do planejamento'});
 await expect(summary.locator('.nexo-analysis-hero')).toContainText('140,70');
 await view.getByLabel('Horizonte',{exact:true}).selectOption('3');
 await expect(summary.locator('.nexo-analysis-hero')).toContainText('70,35');
 await view.getByLabel('Horizonte',{exact:true}).selectOption('12');
 await expect(summary.locator('.nexo-analysis-hero')).toContainText('281,40');
 await view.getByLabel('Horizonte',{exact:true}).selectOption('6');
 await summary.getByRole('button',{name:/Sem vencimento definido/}).click();
 await expect(page.getByRole('dialog')).toContainText('Serviço mensal sintético');
 await expect(page.getByRole('dialog')).toContainText('140,70');
 await page.keyboard.press('Escape');
 await nav.getByRole('button',{name:'Início',exact:true}).click();
 await page.getByRole('button',{name:'O que vem aí?'}).click();
 await expect(page.locator('.nexo-manual-estimate')).toContainText('23,45');
});

test('análises de planejamento e investimentos adaptam largura e tema',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await page.goto('/');
 await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Investimentos',exact:true}).click();
 const region=page.getByRole('region',{name:'Patrimônio e aportes'});
 await expect(region).toBeVisible();await expect(region.locator('.nexo-history-point')).toHaveCount(6);
 await region.getByLabel('Horizonte do histórico').selectOption('3');
 await expect(region.locator('.nexo-history-point')).toHaveCount(3);
 await region.getByLabel('Horizonte do histórico').selectOption('12');
 await expect(region.locator('.nexo-history-point')).toHaveCount(12);
 await region.getByLabel('Horizonte do histórico').selectOption('6');
 for(const theme of ['dark','light']){
  if(theme==='light')await page.getByRole('button',{name:'Usar tema claro',exact:true}).click();
  for(const width of [320,360,375,390,430,768,1024,1440]){
   await page.setViewportSize({width,height:844});
   await expect(region).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
  }
 }
 await region.locator('.nexo-history-point').last().click();await expect(page.getByRole('dialog')).toContainText('Saldo na data de corte');await page.keyboard.press('Escape');
 await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Planejamento',exact:true}).click();
 const planning=page.getByRole('region',{name:'Cadastros do planejamento'});await expect(planning.locator('.nexo-analysis-hero')).toBeVisible();
 for(const theme of ['light','dark']){if(theme==='dark')await page.getByRole('button',{name:'Usar tema escuro',exact:true}).click();for(const width of [320,360,375,390,430,768,1024,1440]){await page.setViewportSize({width,height:844});await expect(width<=760?page.getByRole('region',{name:'Resumo do planejamento'}):planning).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);}}
});
