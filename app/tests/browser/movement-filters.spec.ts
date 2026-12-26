import {expect,test} from '@playwright/test';
import {closeItem,openFilters,openItem} from './phone-lists';

test('painel premium pesquisa, combina filtros e limpa sem alterar movimentações',async({page},info)=>{
 await page.goto('/?test=1');
 await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
 await page.getByLabel('Nome da conta').fill('Conta sintética filtro');
 await page.getByPlaceholder('R$ 0,00').fill('100,00');
 await page.getByRole('button',{name:'Criar conta'}).click();
 await page.getByRole('button',{name:'Novo lançamento',exact:true}).last().click();
 const dialog=page.getByRole('dialog');
 await dialog.getByLabel('Valor em reais').fill('18,00');
 await dialog.getByLabel(/Descrição/).fill('Compra sintética filtro');
 await dialog.getByRole('button',{name:/^Salvar (lançamento|despesa|receita|transferência|previsão)$/}).click();
 await expect(dialog).toHaveCount(0);
 const mobile=info.project.name==='mobile-edge';
 await page.getByRole('navigation',{name:mobile?'Navegação móvel':'Navegação principal'}).getByRole('button',{name:mobile?'Gastos':'Movimentações',exact:true}).click();
 const panel=await openFilters(page,info);
 const search=page.getByRole('searchbox',{name:'Buscar'});
 const clear=panel.getByRole('button',{name:'Limpar filtros'});
 const account=panel.getByLabel('Filtrar por conta');
 const category=panel.getByLabel('Filtrar por categoria');
 const period=panel.getByRole('button',{name:/^Período das movimentações:/});
 const status=panel.getByLabel('Status',{exact:true});
 const purchase=page.locator(mobile?'.nx-item':'.history-row').filter({hasText:'Compra sintética filtro'});
 await expect(panel).toBeVisible();await expect(clear).toBeDisabled();await expect(purchase).toHaveCount(1);
 await search.fill('inexistente-9876');
 await expect(page.getByText('Nenhuma movimentação corresponde aos filtros selecionados.')).toBeVisible();
 await clear.click();await expect(search).toHaveValue('');await expect(purchase).toHaveCount(1);
 await account.selectOption({label:'Conta sintética filtro'});
 await category.selectOption('uncategorized');
 await status.selectOption('cancelled');
 await period.click();
 await panel.getByRole('button',{name:'Personalizado',exact:true}).click();
 await panel.getByLabel('Data inicial').fill('01/01/2000');await panel.getByLabel('Data final').fill('31/01/2000');
 await panel.getByRole('button',{name:'Aplicar período'}).click();
 await search.fill('Compra');
 await expect(purchase).toHaveCount(0);
 await clear.click();
 for(const field of [account,category,status])await expect(field).toHaveValue('all');
 await expect(period).toHaveAccessibleName('Período das movimentações: Todos os períodos');await expect(search).toHaveValue('');await expect(clear).toBeDisabled();
 await expect(purchase).toHaveCount(1);
 for(const theme of ['dark','light'] as const){
  await expect(page.locator('.app-shell')).toHaveAttribute('data-theme',theme);
  for(const width of mobile?[320,360,390,430]:[768,1024,1280,1440,1920]){
   await page.setViewportSize({width,height:844});
   const metrics=await panel.evaluate(el=>{
    const box=el.getBoundingClientRect();
    const search=document.querySelector('.movement-search-field')!.getBoundingClientRect();
    const controls=el.querySelector('.movement-filter-controls')!.getBoundingClientRect();
    const outside=[...el.querySelectorAll('input,select,button')].some(node=>{const r=node.getBoundingClientRect();return r.left<box.left-1||r.right>box.right+1;});
    return {above:search.bottom<=controls.top,searchWidth:search.width,controlsWidth:controls.width,outside,overflow:document.documentElement.scrollWidth>innerWidth+1};
   });
   expect(metrics.above).toBe(true);if(!mobile)expect(Math.abs(metrics.searchWidth-metrics.controlsWidth)).toBeLessThan(2);
   expect(metrics.outside).toBe(false);expect(metrics.overflow).toBe(false);
  }
  await openItem(page,info,'Compra sintética filtro');
  const actionMetrics=await page.locator('.history-row').filter({hasText:'Compra sintética filtro'}).evaluate(el=>{
    const row=el.getBoundingClientRect(),buttons=[...el.querySelectorAll('.history-actions button')].map(b=>b.getBoundingClientRect());
    return {inside:buttons.every(r=>r.left>=row.left-1&&r.right<=row.right+1),actionDisplay:getComputedStyle(el.querySelector('.history-actions')!).display};
  });
  expect(actionMetrics.inside).toBe(true);expect(actionMetrics.actionDisplay).toBe(mobile?'flex':'grid');
  await closeItem(page,info);
  if(!mobile){await purchase.hover();await expect(purchase.locator('.movement-row')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');}
  await info.attach('filtros-'+theme,{body:await panel.screenshot({animations:'disabled'}),contentType:'image/png'});
  if(theme==='dark')await page.getByRole('button',{name:'Usar tema claro'}).click();
 }
});
