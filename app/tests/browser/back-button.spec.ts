import {test,expect} from '@playwright/test';
test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
test('voltar fecha a janela antes de sair',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('nexo.bank.entrance-off','1'));
  await page.goto('./?local=1');
  const share=page.locator('button[aria-label="Compartilhar NEXO Bank"]:visible').first();
  const url=page.url();
  await share.click();await expect(page.locator('dialog[open]')).toHaveCount(1);
  await page.goBack();await expect(page.locator('dialog[open]')).toHaveCount(0);expect(page.url()).toBe(url);
  await share.click();await page.locator('dialog[open] button[aria-label*="echar"]').first().click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.waitForTimeout(400);
  expect(await page.evaluate(()=>history.state?.nexoLayer??null)).toBeNull();
  await share.click();await page.goBack();await expect(page.locator('dialog[open]')).toHaveCount(0);expect(page.url()).toBe(url);
});
