import {expect,test} from '@playwright/test';
test('metas: cadastro e aporte persistem no planejamento',async({page})=>{
 await page.goto('/');
 const go=async()=>{if((page.viewportSize()?.width??1280)<761){await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();await page.locator('.more-menu > button').filter({hasText:'Planejamento'}).click();}else await page.getByRole('button',{name:'Planejamento',exact:true}).click();await page.getByRole('tab',{name:'Organização',exact:true}).click();await page.getByRole('tab',{name:'Metas e reservas',exact:true}).click();};
 await go();await page.getByText('Aportes declarados (registros independentes)',{exact:true}).click();await page.getByRole('button',{name:'Nova meta',exact:true}).click();const dialog=page.getByRole('dialog');
 await dialog.getByLabel('Nome da meta').fill('Meta sintética');await dialog.getByLabel('Valor objetivo (R$)',{exact:true}).fill('1000,00');await dialog.getByRole('button',{name:'Salvar',exact:true}).click();
 await expect(dialog).toHaveCount(0);await page.getByRole('button',{name:'Registrar aporte',exact:true}).click();
 await dialog.getByLabel('Valor do aporte (R$)',{exact:true}).fill('250,00');await dialog.getByRole('button',{name:'Salvar',exact:true}).click();await expect(dialog).toHaveCount(0);
 await expect(page.getByRole('progressbar',{name:'Progresso Meta sintética'})).toHaveAttribute('value','25');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.reload();await go();await page.getByText('Aportes declarados (registros independentes)',{exact:true}).click();await expect(page.getByRole('progressbar',{name:'Progresso Meta sintética'})).toHaveAttribute('value','25');
});

test('metas vinculadas são o resumo principal e preservam prioridade e marcos',async({page})=>{
 await page.setViewportSize({width:1280,height:900});await page.goto('/');
 await page.getByRole('button',{name:'Planejamento',exact:true}).click();await page.getByRole('tab',{name:'Organização',exact:true}).click();await page.getByRole('tab',{name:'Metas e reservas',exact:true}).click();
 await page.getByText('Adicionar nova meta',{exact:true}).click();
 const region=page.getByRole('region',{name:'Metas financeiras',exact:true});
 await region.getByLabel('Nome da meta',{exact:true}).fill('Reserva de emergência');
 await region.getByLabel('Valor-alvo (opcional)',{exact:true}).fill('3000');
 await region.getByLabel('Prioridade da nova meta',{exact:true}).selectOption('high');
 await region.getByRole('button',{name:'Adicionar meta',exact:true}).click();
 const record=region.locator('.planning-record').filter({hasText:'Reserva de emergência'});
 await expect(record).toContainText('prioridade Alta');await expect(record).toContainText('Sem registros');await expect(record.locator('[aria-label="Marcos da reserva de emergência"]')).toBeVisible();
 await expect(region.locator('.forecast-grid').getByText('1',{exact:true})).toHaveCount(2);
 await expect(page.getByRole('heading',{name:'Histórico de metas e aportes declarados'})).not.toBeVisible();
 await record.getByText('Editar meta e prazo',{exact:true}).click();await expect(record.getByLabel('Valor-alvo (vazio se desconhecido)')).toHaveValue('3000');
});
