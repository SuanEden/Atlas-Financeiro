import {expect,test} from '@playwright/test';
test('Nexos opens its own financial action center and keeps Nexo Tasks external',async({page})=>{
 await page.goto('/');
 if((page.viewportSize()?.width??1280)<761)await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
 await page.getByRole('button',{name:'Nexos',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Nexos',exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Nexos'}).getByRole('link',{name:'Nexo Tasks, abre em nova aba'})).toHaveAttribute('target','_blank');
 await page.getByRole('button',{name:/Revisar despesas/}).click();
 await expect(page.getByRole('heading',{name:'Movimentações',exact:true})).toBeVisible();
});
