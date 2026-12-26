import {expect,test,type Page} from '@playwright/test';

async function tokens(page:Page,theme:'light'|'dark'){
 const shell=page.locator('.app-shell');
 await expect(shell).toHaveAttribute('data-theme',theme);
 const values=await shell.evaluate(el=>{
  const s=getComputedStyle(el);
  return Object.fromEntries(['--bg','--accent','--positive','--negative','--atlas-radius-card','--atlas-radius-control','--atlas-page-gutter'].map(k=>[k,s.getPropertyValue(k).trim().toLowerCase()]));
 });
 expect(values['--bg']).toBe(theme==='dark'?'#0e0e10':'#f4f5ed');
 expect(values['--accent']).toBe(theme==='dark'?'#a6ff00':'#176b46');
 expect(values['--positive']).not.toBe(values['--negative']);
 if(theme==='dark'){
  const contrast=await shell.evaluate(el=>{
   const s=getComputedStyle(el);
   const lum=(hex:string)=>{const rgb=hex.trim().match(/[0-9a-f]{2}/gi)!.map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]!*.2126+rgb[1]!*.7152+rgb[2]!*.0722};
   const ratio=(a:string,b:string)=>{const x=lum(s.getPropertyValue(a)),y=lum(s.getPropertyValue(b));return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
   return {text:ratio('--ink','--surface'),muted:ratio('--muted','--surface'),action:ratio('--atlas-on-accent','--accent'),field:ratio('--atlas-field-line','--atlas-field'),error:ratio('--danger','--surface')};
  });
  expect(contrast.text).toBeGreaterThanOrEqual(4.5);
  expect(contrast.muted).toBeGreaterThanOrEqual(4.5);
  expect(contrast.action).toBeGreaterThanOrEqual(4.5);
  expect(contrast.field).toBeGreaterThanOrEqual(3);
  expect(contrast.error).toBeGreaterThanOrEqual(4.5);
 }
 expect(values['--atlas-radius-card']).toBe('16px');
 expect(values['--atlas-radius-control']).toBe('12px');
}
test('Atlas: identidade original, acabamento e dimensões consistentes nos dois temas',async({page},info)=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/');
 const mobile=info.project.name==='mobile-edge';
 const nav=page.getByRole('navigation',{name:mobile?'Navegação móvel':'Navegação principal'});
 async function open(name:string,heading:string){
  if(mobile&&name!=='Início'&&name!=='Gastos'){
   await nav.getByRole('button',{name:'Mais',exact:true}).click();
   const menu=page.locator('.more-menu');
   if(name==='Investimentos'||name==='Planejamento')await menu.locator('button').filter({hasText:name}).click();
   else await menu.getByRole('button',{name,exact:true}).click();
  }else if(!mobile&&name==='Central de dados'){
   await page.getByRole('button',{name,exact:true}).click();
  }else await nav.getByRole('button',{name,exact:true}).click();
  await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 }
 for(const theme of ['dark','light'] as const){
  await tokens(page,theme);
  await open('Início','Visão geral');
  await expect(page.locator('.money-summary > div').first()).toHaveCSS('border-radius','16px');
  await expect(page.locator('.money-summary > div').first()).toHaveCSS('background-image',theme==='dark'?'none':/linear-gradient/);
  await expect(page.locator('.money-summary > div').first()).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  if(mobile){
   const viewport=page.viewportSize()!;
   for(const width of [320,360,390,430]){
    await page.setViewportSize({width,height:viewport.height});
    const rail=page.locator('.money-summary');
    const bounds=await rail.evaluate(el=>({right:el.getBoundingClientRect().right,width:document.documentElement.clientWidth,documentWidth:document.documentElement.scrollWidth,scrollable:el.scrollWidth>el.clientWidth}));
    expect(bounds.right).toBeLessThanOrEqual(bounds.width+1);
    expect(bounds.documentWidth).toBeLessThanOrEqual(bounds.width+1);
    expect(bounds.scrollable).toBe(true);
   }
   await page.setViewportSize(viewport);
  }
  await open(mobile?'Gastos':'Movimentações','Movimentações');
  await open('Contas','Contas');
  await page.getByRole('button',{name:'Nova conta'}).click();
  const dialog=page.getByRole('dialog');
  const field=dialog.getByLabel('Nome da conta');
  await expect(field).toHaveCSS('border-radius','12px');
  await field.focus();
  await expect(field).not.toHaveCSS('box-shadow','none');
  await expect(field).toHaveCSS('transition-duration','0s');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await open('Investimentos','Investimentos');
  await open('Planejamento','Planejamento financeiro');
  const planningCard=page.locator('#planning-panel-overview > section[aria-labelledby="planning-summary-title"] > .forecast-grid > div').first();
  if((page.viewportSize()?.width??1280)>760){
  await expect(planningCard).toHaveCSS('background-image',theme==='dark'?'none':/linear-gradient/);
  await expect(planningCard).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  }else await expect(page.getByRole('region',{name:'Resumo do planejamento'})).toBeVisible();
  await open('Categorias','Categorias');
  await open('Bancos','Bancos conectados');
  await open('Central de dados','Central de dados');
  await tokens(page,theme);
  await open('Início','Visão geral');
  await info.attach('atlas-glass-'+theme,{body:await page.screenshot({fullPage:true,animations:'disabled'}),contentType:'image/png'});
  if(theme==='dark')await page.getByRole('button',{name:'Usar tema claro'}).click();
 }
 await page.reload();await tokens(page,'light');
});
