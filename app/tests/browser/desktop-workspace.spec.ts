import {expect,test} from '@playwright/test';
test('desktop restores a full-width dashboard and searches locally by month',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await page.goto('/');
 const balance=page.locator('.dashboard-balance'),search=page.getByRole('region',{name:'O que você quer entender?'});
 await expect(balance).toBeVisible();await expect(search).toBeVisible();
 const a=await balance.boundingBox(),b=await search.boundingBox();expect(a&&b).toBeTruthy();expect(b!.y).toBeGreaterThan(a!.y+a!.height-1);expect(Math.abs(a!.width-b!.width)).toBeLessThan(3);
 await search.getByRole('searchbox').fill('loja inexistente 9f8a');await search.getByRole('button',{name:'Pesquisar',exact:true}).click();
 await expect(search.getByText('Nenhum lançamento liquidado corresponde à pesquisa.',{exact:false})).toBeVisible();
 await search.getByRole('button',{name:'Quanto recebi?',exact:true}).click();await expect(search.getByText('Entradas realizadas no mês',{exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Gráficos financeiros'})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
