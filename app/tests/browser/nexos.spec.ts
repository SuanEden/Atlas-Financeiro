import {expect,test} from '@playwright/test';
test('Nexo Listas permanece externo; não existe uma segunda área Nexos ou Plano pessoal',async({page})=>{
 await page.goto('/');
 const mobile=(page.viewportSize()?.width??1280)<761;
 if(mobile)await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
 const scope=mobile?page.locator('.more-menu'):page.locator('.sidebar');
 await expect(scope.getByRole('button',{name:'Nexos',exact:true})).toHaveCount(0);
 await expect(scope.getByRole('button',{name:'Plano pessoal',exact:true})).toHaveCount(0);
 await expect(scope.getByRole('link',{name:'Nexo Listas, abre em nova aba'})).toHaveAttribute('target','_blank');
 await scope.getByRole('button',{name:/^Planejamento/}).click();
 await expect(page.getByRole('tablist',{name:'Grupos do planejamento'}).getByRole('tab')).toHaveCount(4);
});
