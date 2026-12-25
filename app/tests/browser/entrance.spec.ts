import {expect,test} from '@playwright/test';

test.use({storageState:{cookies:[],origins:[]}});

test('a animação de entrada toca uma vez, sai sozinha e não repete ao recarregar',async({page})=>{
  await page.goto('/?test=1');
  const entrance=page.locator('.nexo-entrance');
  await expect(entrance).toBeVisible();
  await expect(entrance).toHaveCount(0,{timeout:12_000});
  await page.reload();
  await expect(page.locator('#root > *').first()).toBeVisible();
  await expect(entrance).toHaveCount(0);
});

test('um toque pula a animação',async({page})=>{
  await page.goto('/?test=1');
  await page.locator('.nexo-entrance').click();
  await expect(page.locator('.nexo-entrance')).toHaveCount(0);
});
