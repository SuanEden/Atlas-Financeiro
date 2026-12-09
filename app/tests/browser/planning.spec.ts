import { expect, test } from '@playwright/test';

test('planejamento reutiliza cartões, filtro de período e navegação do Atlas', async ({page}) => {
  await page.goto('/');
  const mobile=(page.viewportSize()?.width??1280)<761;
  if(mobile) await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
  await page.getByRole('button',{name:mobile?/Planejamento/:'Planejamento',exact:!mobile}).click();
  const view=page.getByRole('region',{name:'Planejamento financeiro'});
  await expect(view.getByRole('heading',{name:'Planejamento financeiro'})).toBeVisible();
  await expect(view.locator('#planning-panel-overview > section[aria-labelledby=\'planning-summary-title\'] > .forecast-grid > div')).toHaveCount(6);
  const period = view.getByRole('group', { name: 'Mês inicial do planejamento', exact: true });
  await expect(period.getByRole('combobox', { name: 'Mês inicial do planejamento — mês', exact: true })).toBeVisible();
  await expect(period.getByRole('combobox', { name: 'Mês inicial do planejamento — ano', exact: true })).toBeVisible();
  const projection=view.getByRole('region',{name:'Projeção mensal de caixa'});
  await expect(projection).toBeVisible();
  await projection.getByLabel('Horizonte').selectOption('3');
  await expect(projection.locator('tbody tr')).toHaveCount(3);
  await projection.getByLabel('Horizonte').selectOption('12');
  await expect(projection.locator('tbody tr')).toHaveCount(12);
  await expect(view.getByRole('region',{name:'Relatório financeiro mensal'})).toBeVisible();
  await expect(view.locator('.upcoming-obligations .compact-empty')).toBeVisible();
  await expect(view.locator('#planning-panel-overview > section[aria-labelledby=\'planning-summary-title\'] > .forecast-grid > div').first()).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  for(const [group,tab,heading] of [['Organização','Orçamentos','Orçamento mensal'],['Crédito','Dívidas','Gerenciamento de dívidas'],['Crédito','Cartões','Cartões e faturas'],['Organização','Metas e reservas','Metas financeiras'],['Compromissos','Recorrências','Recorrências planejadas'],['Compromissos','Despesas compartilhadas','Despesas compartilhadas']] as const){
    await view.getByRole('tab',{name:group,exact:true}).click();
    await view.getByRole('tab',{name:tab,exact:true}).click();
    await expect(view.locator('.planning-tab-panel').getByRole('heading',{name:heading,exact:true})).toBeVisible();
    await expect(view.getByRole('tab',{name:tab,exact:true})).toHaveAttribute('aria-selected','true');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
  await view.getByRole('tab',{name:'Visão geral',exact:true}).click();
  await page.getByRole('button',{name:'Ver movimentações',exact:true}).click();
  await expect(view).toHaveCount(0);
});
