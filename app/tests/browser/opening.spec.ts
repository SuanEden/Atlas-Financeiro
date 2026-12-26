import { expect, test } from '@playwright/test';

test('abertura exibe o celeiro animado antes do carregamento e libera a interface ao concluir',async({page})=>{
  let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/src/main.tsx',async route=>{await gate;await route.continue();});
  try{
    await page.goto('/',{waitUntil:'commit'});
    const opening=page.locator('#atlas-initial-opening');
    await expect(opening).toBeVisible();
    await expect(opening).toHaveClass(/atlas-opening/);
    await expect(opening.locator('.atlas-opening-inner')).toBeVisible();
    await expect(opening).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(opening).toHaveCSS('background-image','none');
    const preview=page.locator('.atlas-startup-shell');
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute('inert','');
    await expect(preview).toHaveAttribute('aria-hidden','true');
    await expect(preview).toHaveCSS('background-color','rgb(14, 14, 16)');
    await expect(preview.locator('.atlas-loading-metrics > div')).toHaveCount(4);
    expect(await preview.evaluate(el=>el.querySelectorAll('button,input,a,[tabindex]').length)).toBe(0);
    expect(await preview.textContent()).not.toContain('R$');
    const image=opening.locator('.atlas-opening-art img');
    await expect(image).toHaveAttribute('src',/\/opening-celeiro\.svg$/);
    await expect(image).toBeVisible();
    expect((await image.boundingBox())!.width).toBeLessThanOrEqual(280);
    await expect(page.locator('.atlas-premium-card')).toHaveCount(0);
    await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth===300&&img.naturalHeight===310)).toBe(true);
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect(image).toBeHidden();
    await page.emulateMedia({reducedMotion:'no-preference'});
  }finally{release();}
  await expect(page.getByRole('heading',{name:'Visão geral',exact:true})).toBeVisible();
  await expect(page.locator('#atlas-initial-opening,.atlas-opening')).toHaveCount(0);
  await expect(page.locator('.atlas-startup-shell')).toBeHidden();
});

test('o carregamento compacto não pinta uma cortina opaca em nenhum tema',async({page})=>{
 await page.goto('/');
 await page.evaluate(()=>{const root=document.createElement('section');root.className='app-shell';root.dataset.theme='dark';root.id='synthetic-loading-test';root.innerHTML='<section class="atlas-opening atlas-opening--overlay"><div class="atlas-opening-inner">Carregando</div></section>';document.body.append(root);});
 const shell=page.locator('#synthetic-loading-test'),overlay=shell.locator('.atlas-opening');
 for(const theme of ['dark','light']){
  await shell.evaluate((e,t)=>{e.setAttribute('data-theme',t);document.documentElement.dataset.atlasOpeningTheme=t;},theme);
  await expect(overlay).toHaveCSS('background-color','rgba(0, 0, 0, 0)');await expect(overlay).toHaveCSS('background-image','none');
  await expect(overlay.locator('.atlas-opening-inner')).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 }
});

test('a prévia respeita o tema claro e não aparece sobre a interface carregada',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('atlas-financeiro:theme:v2','light'));
 let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/src/main.tsx',async route=>{await gate;await route.continue();});
 try{await page.goto('/',{waitUntil:'commit'});const preview=page.locator('.atlas-startup-shell');await expect(preview).toBeVisible();await expect(preview).toHaveCSS('background-color','rgb(244, 245, 237)');await expect(page.locator('#atlas-initial-opening')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');}
 finally{release();}
 await expect(page.getByRole('heading',{name:'Visão geral',exact:true})).toBeVisible();await expect(page.locator('.atlas-startup-shell')).toBeHidden();
});
