import {expect,test} from '@playwright/test';
test('consolidação: indicadores e rateio personalizado persistem sem extrapolar a tela',async({page})=>{
 await page.goto('/');
 await expect(page.getByRole('region',{name:'Indicadores de gestão financeira'})).toBeVisible();
 const go=async()=>{if((page.viewportSize()?.width??1280)<761){await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();await page.locator('.more-menu > button').filter({hasText:'Planejamento'}).click();}else await page.getByRole('button',{name:'Planejamento',exact:true}).click();await page.getByRole('tab',{name:'Compromissos',exact:true}).click();await page.getByRole('tab',{name:'Despesas compartilhadas',exact:true}).click();};
 await go();if((page.viewportSize()?.width??1280)<761)await page.getByRole('button',{name:'Dividir uma despesa'}).click();await page.getByLabel('Assinatura/despesa').fill('Rateio sintético');await page.getByLabel('Valor total',{exact:true}).fill('90,00');await page.getByLabel('Minha parte (vazio = R$ 0,00)').fill('30,00');await page.getByLabel('Participantes (separados por vírgulas)').fill('A, B');
 await page.getByLabel('Rateio da parte de terceiros').selectOption('custom');await page.getByLabel('Parte de A (R$)').fill('40,00');await page.getByLabel('Parte de B (R$)').fill('20,00');await page.getByRole('button',{name:'Criar controle compartilhado'}).click();
 if((page.viewportSize()?.width??1280)<761){await expect(page.getByText('A: parte R$ 40,00',{exact:false})).toBeAttached();await page.getByRole('dialog').getByRole('button',{name:'Fechar',exact:true}).click();}
 await expect(page.getByText('A: parte R$ 40,00',{exact:false})).toBeVisible();await expect(page.getByText('B: parte R$ 20,00',{exact:false})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.reload();await go();await expect(page.getByText('A: parte R$ 40,00',{exact:false})).toBeVisible();
 await page.getByRole('tab',{name:'Organização',exact:true}).click();await page.getByRole('tab',{name:'Preferências de conta',exact:true}).click();
 await expect(page.getByRole('region',{name:'Patrimônio líquido declarado'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
