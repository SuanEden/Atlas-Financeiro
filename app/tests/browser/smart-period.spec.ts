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
