import {expect,test} from '@playwright/test';
test('metas: cadastro e aporte persistem no planejamento',async({page})=>{
 await page.goto('/');
 const go=async()=>{if((page.viewportSize()?.width??1280)<761){await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();await page.locator('.more-menu > button').filter({hasText:'Planejamento'}).click();}else await page.getByRole('button',{name:'Planejamento',exact:true}).click();await page.getByRole('tab',{name:'Organização',exact:true}).click();await page.getByRole('tab',{name:'Metas e reservas',exact:true}).click();};
 await go();await page.getByRole('button',{name:'Nova meta',exact:true}).click();const dialog=page.getByRole('dialog');
 await dialog.getByLabel('Nome da meta').fill('Meta sintética');await dialog.getByLabel('Valor objetivo (R$)',{exact:true}).fill('1000,00');await dialog.getByRole('button',{name:'Salvar',exact:true}).click();
 await expect(dialog).toHaveCount(0);await page.getByRole('button',{name:'Registrar aporte',exact:true}).click();
 await dialog.getByLabel('Valor do aporte (R$)',{exact:true}).fill('250,00');await dialog.getByRole('button',{name:'Salvar',exact:true}).click();await expect(dialog).toHaveCount(0);
 await expect(page.getByRole('progressbar',{name:'Progresso Meta sintética'})).toHaveAttribute('value','25');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.reload();await go();await expect(page.getByRole('progressbar',{name:'Progresso Meta sintética'})).toHaveAttribute('value','25');
});
