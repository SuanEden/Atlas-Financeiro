import {expect,test} from '@playwright/test';
test('períodos inteligentes em português compartilham consulta e resultado, validam datas e preservam layout',async({page},info)=>{
 await page.goto('/');
 const search=page.getByRole('region',{name:'O que você quer entender?'});
 const trigger=search.getByRole('button',{name:/^Período da consulta:/});
 const result=page.getByRole('region',{name:'Resultado realizado'});
 const resultTrigger=result.getByRole('button',{name:/^Período do resultado:/});
 await trigger.click();
 await search.getByRole('button',{name:'Últimos 3 meses',exact:true}).click();
 await expect(trigger).toHaveAttribute('aria-expanded','false');
 await search.getByRole('button',{name:'Quanto recebi?',exact:true}).click();
 await expect(search.getByText('Entradas realizadas no período',{exact:true})).toBeVisible();
 await trigger.click();
 await expect(search.getByLabel('Data inicial')).toHaveCount(0);
 await search.getByRole('button',{name:'Personalizado',exact:true}).click();
 await search.getByLabel('Data inicial').fill('31/02/2026');
 await search.getByLabel('Data final').fill('01/03/2026');
 await search.getByRole('button',{name:'Aplicar período'}).click();
 await expect(search.getByRole('alert')).toBeVisible();
 await search.getByLabel('Data inicial').fill('15/12/2026');
 await search.getByLabel('Data final').fill('01/11/2026');
 await search.getByRole('button',{name:'Aplicar período'}).click();
 await expect(search.getByRole('alert')).toContainText('data inicial');
 await search.getByLabel('Data inicial').fill('01/11/2026');
 await search.getByLabel('Data final').fill('07/12/2026');
 await search.getByRole('button',{name:'Aplicar período'}).click();
 await expect(trigger).toHaveAccessibleName('Período da consulta: 01/11/2026 – 07/12/2026');
 await expect(resultTrigger).toHaveAccessibleName('Período do resultado: 01/11/2026 – 07/12/2026');
 await resultTrigger.click();
 await result.getByRole('button',{name:'Este mês',exact:true}).click();
 await expect(search.getByText('Entradas realizadas no mês',{exact:true})).toBeVisible();
 await trigger.click();
 for(const width of info.project.name==='mobile-edge'?[320,360,390,430]:[1024,1440]){
  await page.setViewportSize({width,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 }
 await info.attach('periodos-inteligentes',{body:await search.screenshot({animations:'disabled'}),contentType:'image/png'});
 await page.keyboard.press('Escape');
 await expect(trigger).toHaveAttribute('aria-expanded','false');
});

test('shared calendar supports keyboard range selection in period picker',async({page})=>{
 await page.goto('/');const region=page.getByRole('region',{name:'O que você quer entender?'});
 await region.getByRole('button',{name:/^Período da consulta:/}).click();await region.getByRole('button',{name:'Personalizado',exact:true}).click();
 const day=region.locator('[data-chart-date]').first();const first=await day.getAttribute('data-chart-date');if(!first)throw Error('calendar missing');
 await day.focus();await page.keyboard.press('Enter');await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');
 const next=new Date(first+'T12:00:00Z');next.setUTCDate(next.getUTCDate()+1);
 await expect(region.getByLabel('Data inicial')).toHaveValue(first.split('-').reverse().join('/'));
 await expect(region.getByLabel('Data final')).toHaveValue(next.toISOString().slice(0,10).split('-').reverse().join('/'));
 await region.getByRole('button',{name:'Aplicar período'}).click();await expect(region.getByRole('button',{name:/^Período da consulta:/})).toHaveAttribute('aria-expanded','false');
});

test('seletor flutuante não desloca controles e fecha ao clicar fora',async({page})=>{
 await page.goto('/');const region=page.getByRole('region',{name:'O que você quer entender?'});
 const trigger=region.getByRole('button',{name:/^Período da consulta:/}),search=region.getByRole('button',{name:'Pesquisar',exact:true});
 await trigger.scrollIntoViewIfNeeded();
 const relativePosition=()=>search.evaluate(el=>{const r=el.getBoundingClientRect(),parent=el.closest('.financial-search-form')!.getBoundingClientRect();return {x:r.x-parent.x,y:r.y-parent.y,width:r.width,height:r.height};});
 const before=await relativePosition();await trigger.click();
 await expect(region.locator('.smart-period-premium')).toBeVisible();
 expect(await relativePosition()).toEqual(before);
 await expect(region.getByLabel('Data inicial')).toHaveCount(0);
 await region.getByRole('button',{name:'Personalizado',exact:true}).click();
 await expect(region.getByLabel('Data inicial')).toBeVisible();
 await page.keyboard.press('Escape');await expect(trigger).toHaveAttribute('aria-expanded','false');
 await expect(trigger).toBeFocused();
 await trigger.click();
 await page.evaluate(()=>{document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));});
 await expect(trigger).toHaveAttribute('aria-expanded','false');
});
