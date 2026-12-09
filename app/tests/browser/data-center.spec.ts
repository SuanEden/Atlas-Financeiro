import {expect,test} from '@playwright/test';
test('central de dados compacta mantém detalhes recolhidos e acessíveis',async({page})=>{
 await page.goto('/');
 if((page.viewportSize()?.width??1280)<761) await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
 await page.getByRole('button',{name:'Central de dados',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Central de dados',exact:true})).toBeVisible();
 await expect(page.locator('.data-center-stats > div')).toHaveCount(3);
 await expect(page.locator('.data-action')).toHaveCount(5);
 await expect(page.locator('.data-action[open]')).toHaveCount(0);
 await page.getByText('Diagnóstico e versões',{exact:true}).click();
 await page.getByRole('button',{name:'Executar diagnóstico local'}).click();
 await expect(page.getByRole('region',{name:'Resultado do diagnóstico'})).toContainText('Estrutura financeira local validada.');
 await page.getByText('Histórico de atualizações',{exact:true}).click();
 await expect(page.getByText('v0.11.44',{exact:true})).toBeVisible();
 await page.getByText('Diagnóstico e versões',{exact:true}).click();
 await page.locator('.data-action--export > summary').click();
 await expect(page.getByRole('button',{name:'Baixar backup'})).toBeVisible();
 await page.locator('.data-action--export > summary').click();
 await expect(page.getByRole('button',{name:'Baixar backup'})).toBeHidden();
 await page.locator('.data-action--import > summary').click();
 await expect(page.getByLabel('Arquivo JSON de I2')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('reinicialização permanece bloqueada e arquivo incompatível não altera registros',async({page})=>{await page.goto('/');if((page.viewportSize()?.width??1280)<761)await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();await page.getByRole('button',{name:'Central de dados',exact:true}).click();await page.locator('.data-action--initialization > summary').click();await expect(page.getByText('Reinicialização e aplicação indisponíveis nesta etapa.')).toBeVisible();await page.getByLabel('Arquivo JSON de configuração inicial').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from('{"format":"atlas-financeiro-package"}')});await expect(page.getByRole('alert')).toContainText('Formato de configuração inicial incompatível');await expect(page.locator('.data-center-stats')).toContainText('0');});
