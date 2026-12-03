import { expect, test } from '@playwright/test';

test('planejamento reutiliza cartões, filtro de período e navegação do Atlas', async ({page}) => {
  await page.goto('/');
  const mobile=(page.viewportSize()?.width??1280)<761;
  if(mobile) await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
  await page.getByRole('button',{name:mobile?/Planejamento/:'Planejamento',exact:!mobile}).click();
  const view=page.getByRole('region',{name:'Planejamento financeiro'});
  await expect(view.getByRole('heading',{name:'Planejamento financeiro'})).toBeVisible();
  await expect(view.locator('#planning-panel-overview .forecast-grid > div')).toHaveCount(6);
  await expect(view.getByLabel('Mês inicial do planejamento')).toBeVisible();
  await expect(view.locator('.upcoming-obligations .compact-empty')).toBeVisible();
  await expect(view.locator('#planning-panel-overview .forecast-grid > div').first()).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  for(const [tab,heading] of [['Orçamento','Orçamento mensal'],['Dívidas','Gerenciamento de dívidas'],['Cartões','Cartões e faturas'],['Metas','Metas financeiras']] as const){
    await view.getByRole('tab',{name:tab,exact:true}).click();
    await expect(view.getByRole('tabpanel').getByRole('heading',{name:heading,exact:true})).toBeVisible();
    await expect(view.getByRole('tab',{name:tab,exact:true})).toHaveAttribute('aria-selected','true');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
  await view.getByRole('tab',{name:'Visão geral',exact:true}).click();
  await page.getByRole('button',{name:'Ver movimentações',exact:true}).click();
  await expect(view).toHaveCount(0);
});
