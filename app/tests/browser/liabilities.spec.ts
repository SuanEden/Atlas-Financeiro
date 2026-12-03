import {expect,test} from '@playwright/test';
test('cadastro de dívida e compra parcelada não cria movimentação de caixa',async({page})=>{
 await page.goto('/');
 const mobile=(page.viewportSize()?.width??1280)<761;
 if(mobile){await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();await page.locator('.more-menu > button').filter({hasText:'Planejamento'}).click();}
 else await page.getByRole('button',{name:'Planejamento',exact:true}).click();
 const panel=page.getByRole('region',{name:'Dívidas, cartões e faturas'});
 await panel.getByText('Novo cadastro',{exact:true}).click();
 await panel.getByLabel('Nome do compromisso').fill('Credor sintético');
 await panel.getByLabel('Valor original (R$)',{exact:true}).fill('900,00');
 await panel.getByLabel('Valor do compromisso').fill('600,00');
 await panel.getByLabel('Número de parcelas').fill('3');
 await panel.getByRole('button',{name:'Cadastrar compromisso'}).click();
 await expect(panel.getByRole('status')).toContainText('Nenhum lançamento de caixa');
 await expect(panel.getByText('R$ 600,00',{exact:true}).first()).toBeVisible();
 await panel.getByLabel('Tipo de compromisso').selectOption('card');
 await panel.getByLabel('Nome do compromisso').fill('Cartão sintético');
 await panel.getByLabel('Valor do compromisso').fill('1000,00');
 await panel.getByRole('button',{name:'Cadastrar compromisso'}).click();
 await expect(panel.getByLabel('Nome do compromisso')).toHaveValue('');
 await panel.getByLabel('Tipo de compromisso').selectOption('purchase');
 await panel.getByLabel('Cartão da compra').selectOption({label:'Cartão sintético'});
 await panel.getByLabel('Nome do compromisso').fill('Compra sintética');
 await panel.getByLabel('Valor do compromisso').fill('300,00');
 await panel.getByLabel('Número de parcelas').fill('3');
 await panel.getByRole('button',{name:'Cadastrar compromisso'}).click();
 await expect(panel.getByText('R$ 900,00',{exact:true}).first()).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.reload();
 if(mobile){await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();await page.locator('.more-menu > button').filter({hasText:'Planejamento'}).click();}
 else await page.getByRole('button',{name:'Planejamento',exact:true}).click();
 await expect(panel.getByText('R$ 900,00',{exact:true}).first()).toBeVisible();
});
