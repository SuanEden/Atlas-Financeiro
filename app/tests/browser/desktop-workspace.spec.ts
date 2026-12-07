import {expect,test} from '@playwright/test';
test('desktop decision panels share the first row and charts remain full width',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/');
 const balance=page.locator('.dashboard-balance'),safe=page.locator('.dashboard-spending');
 await expect(balance).toBeVisible();await expect(safe).toBeVisible();
 const a=await balance.boundingBox(),b=await safe.boundingBox();
 expect(a&&b).toBeTruthy();
 expect(Math.abs(a!.y-b!.y)).toBeLessThan(3);
 expect(b!.x).toBeGreaterThan(a!.x+a!.width-1);
 await expect(page.getByRole('region',{name:'Gráficos financeiros'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
