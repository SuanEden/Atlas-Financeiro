import { expect, test } from '@playwright/test';

test('planejamento reutiliza cartões, filtro de período e navegação do Atlas', async ({page}) => {
  await page.goto('/');
  const mobile=(page.viewportSize()?.width??1280)<761;
  if(mobile) await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
  await page.getByRole('button',{name:mobile?/Planejamento/:'Planejamento',exact:!mobile}).click();
  const view=page.getByRole('region',{name:'Planejamento financeiro'});
  await expect(view.getByRole('heading',{name:'Planejamento financeiro'})).toBeVisible();
  await expect(view.locator('.forecast-grid > div')).toHaveCount(6);
  await expect(view.getByLabel('Mês inicial do planejamento')).toBeVisible();
  await expect(view.locator('.upcoming-obligations .compact-empty')).toBeVisible();
  await expect(view.locator('.forecast-grid > div').first()).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Ver movimentações',exact:true}).click();
  await expect(view).toHaveCount(0);
});
