import {expect,test} from '@playwright/test';
test('viewport scrollbar follows theme and remains scrollable',async({page})=>{
 const viewport=page.viewportSize();
 if(!viewport) throw new Error('Viewport explícito necessário');
 // Mantém a largura de cada projeto e cria espaço real para rolagem.
 await page.setViewportSize({width:viewport.width,height:400});
 await page.goto('/');
 await expect(page.locator('.app-shell')).toHaveAttribute('data-theme','dark');
 const root=page.locator('html');
 await expect(root).toHaveCSS('color-scheme','dark');
 await expect(root).toHaveCSS('scrollbar-width','thin');
 await expect(root).toHaveCSS('scrollbar-color','rgb(118, 124, 134) rgb(14, 14, 16)');
 await expect.poll(()=>page.evaluate(()=>{
  const el=document.scrollingElement;
  return el ? el.scrollHeight-el.clientHeight : 0;
 })).toBeGreaterThan(0);
 await page.evaluate(()=>document.scrollingElement?.scrollTo({top:document.scrollingElement.scrollHeight,behavior:'instant'}));
 await expect.poll(()=>page.evaluate(()=>document.scrollingElement?.scrollTop??0)).toBeGreaterThan(0);
 await page.evaluate(()=>document.scrollingElement?.scrollTo({top:0,behavior:'instant'}));
 await page.getByRole('button',{name:'Usar tema claro',exact:true}).click();
 await expect(root).toHaveCSS('color-scheme','light');
 await expect(root).toHaveCSS('scrollbar-color','rgb(125, 137, 117) rgb(244, 245, 237)');
 await page.reload();
 await expect(root).toHaveCSS('scrollbar-color','rgb(125, 137, 117) rgb(244, 245, 237)');
});
