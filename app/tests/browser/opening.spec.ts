import { expect, test } from '@playwright/test';

test('abertura exibe GIF da lamparina antes do carregamento e libera a interface ao concluir',async({page})=>{
  let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/src/main.tsx',async route=>{await gate;await route.continue();});
  try{
    await page.goto('/',{waitUntil:'commit'});
    const opening=page.locator('#atlas-initial-opening');
    await expect(opening).toBeVisible();
    await expect(opening).toHaveClass(/atlas-premium-access/);
    await expect(opening.locator('.atlas-premium-card')).toBeVisible();
    const image=opening.locator('img');
    await expect(image).toHaveAttribute('src',/^data:image\/gif;base64,R0lGOD/);
    await expect(image).toBeVisible();
    expect(await image.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth===960&&img.naturalHeight===600)).toBe(true);
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect(image).toBeHidden();
    await page.emulateMedia({reducedMotion:'no-preference'});
  }finally{release();}
  await expect(page.getByRole('heading',{name:'Visão geral',exact:true})).toBeVisible();
  await expect(page.locator('#atlas-initial-opening,.atlas-opening')).toHaveCount(0);
});
