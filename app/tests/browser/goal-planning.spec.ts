import {expect,test} from '@playwright/test';
test('metas: cadastro e aporte persistem no planejamento',async({page})=>{
 await page.goto('/');
 const go=async()=>{if((page.viewportSize()?.width??1280)<761){await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();await page.locator('.more-menu > button').filter({hasText:'Planejamento'}).click();}else await page.getByRole('button',{name:'Planejamento',exact:true}).click();await page.getByRole('tab',{name:'Organização',exact:true}).click();await page.getByRole('tab',{name:'Metas e reservas',exact:true}).click();};
 const mobile=(page.viewportSize()?.width??1280)<761;
 const open=async()=>{if(mobile)await page.getByRole('button',{name:/^Aportes declarados/}).click();else await page.getByText('Aportes declarados (registros independentes)',{exact:true}).click();};
 const scope=mobile?page.getByRole('dialog').first():page;
 const dialog=mobile?page.getByRole('dialog').nth(1):page.getByRole('dialog');
 await go();await open();await scope.getByRole('button',{name:'Nova meta',exact:true}).last().click();
 await dialog.getByLabel('Nome da meta').fill('Meta sintética');await dialog.getByLabel('Valor objetivo (R$)',{exact:true}).fill('1000,00');await dialog.getByRole('button',{name:'Salvar',exact:true}).click();
 await expect(dialog).toHaveCount(0);await page.getByRole('button',{name:'Registrar aporte',exact:true}).click();
 await dialog.getByLabel('Valor do aporte (R$)',{exact:true}).fill('250,00');await dialog.getByRole('button',{name:'Salvar',exact:true}).click();await expect(dialog).toHaveCount(0);
 await expect(page.getByRole('progressbar',{name:'Progresso Meta sintética'})).toHaveAttribute('value','25');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.reload();await go();await open();await expect(page.getByRole('progressbar',{name:'Progresso Meta sintética'})).toHaveAttribute('value','25');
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

test('planejamento de investimentos compartilha as metas e simula sem criar lançamentos',async({page})=>{
 await page.setViewportSize({width:1280,height:900});await page.goto('/');
 const nav=page.getByRole('navigation',{name:'Navegação principal'});
 await nav.getByRole('button',{name:'Investimentos',exact:true}).click();
 await page.getByRole('tab',{name:'Planejamento de investimentos',exact:true}).click();
 const goalRegion=page.getByRole('region',{name:'Metas financeiras',exact:true});
 await goalRegion.getByText('Adicionar nova meta',{exact:true}).click();
 await goalRegion.getByLabel('Nome da meta',{exact:true}).fill('Objetivo de investimento sintético');
 await goalRegion.getByLabel('Valor-alvo (opcional)',{exact:true}).fill('2500,00');
 await goalRegion.getByRole('button',{name:'Adicionar meta',exact:true}).click();
 await expect(goalRegion.locator('.planning-record').filter({hasText:'Objetivo de investimento sintético'})).toHaveCount(1);
 const sim=page.getByRole('region',{name:'Simulador de investimentos'});
 await sim.getByLabel('Meta de investimento',{exact:true}).selectOption({label:'Objetivo de investimento sintético'});
 await sim.getByLabel('Capital inicial (R$)',{exact:true}).fill('100,00');
 await sim.getByLabel('Aporte mensal simulado (R$)',{exact:true}).fill('100,00');
 await expect(sim).toContainText(/1\.300,00/);await expect(sim).toContainText(/200,00/);
 await nav.getByRole('button',{name:'Planejamento',exact:true}).click();
 await page.getByRole('tab',{name:'Organização',exact:true}).click();
 await page.getByRole('tab',{name:'Investimentos',exact:true}).click();
 await expect(page.getByRole('region',{name:'Metas financeiras'}).locator('.planning-record').filter({hasText:'Objetivo de investimento sintético'})).toHaveCount(1);
 await expect(page.getByRole('region',{name:'Simulador de investimentos'}).getByLabel('Capital inicial (R$)')).toHaveValue('');
 await page.setViewportSize({width:320,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
