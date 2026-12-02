import {expect,test} from '@playwright/test';
test('central de dados compacta mantém detalhes recolhidos e acessíveis',async({page})=>{
 await page.goto('/');
 if((page.viewportSize()?.width??1280)<761) await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
 await page.getByRole('button',{name:'Central de dados',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Central de dados',exact:true})).toBeVisible();
 await expect(page.locator('.data-center-stats > div')).toHaveCount(3);
 await expect(page.locator('.data-action')).toHaveCount(4);
 await expect(page.locator('.data-action[open]')).toHaveCount(0);
 await page.locator('.data-action--export > summary').click();
 await expect(page.getByRole('button',{name:'Baixar backup'})).toBeVisible();
 await page.locator('.data-action--export > summary').click();
 await expect(page.getByRole('button',{name:'Baixar backup'})).toBeHidden();
 await page.locator('.data-action--import > summary').click();
 await expect(page.getByLabel('Arquivo JSON de I2')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
