import {expect,test} from '@playwright/test';
test('viewport scrollbar follows theme and remains scrollable',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/');
 await expect(page.locator('.app-shell')).toHaveAttribute('data-theme','dark');
 const root=page.locator('html');
 await expect(root).toHaveCSS('color-scheme','dark');
 await expect(root).toHaveCSS('scrollbar-width','thin');
 await expect(root).toHaveCSS('scrollbar-color','rgb(105, 115, 96) rgb(9, 10, 9)');
 await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
 await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(0);
 await page.getByRole('button',{name:'Usar tema claro',exact:true}).click();
 await expect(root).toHaveCSS('color-scheme','light');
 await expect(root).toHaveCSS('scrollbar-color','rgb(125, 137, 117) rgb(244, 245, 237)');
 await page.reload();
 await expect(root).toHaveCSS('scrollbar-color','rgb(125, 137, 117) rgb(244, 245, 237)');
});
