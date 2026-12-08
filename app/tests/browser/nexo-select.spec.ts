import {expect,test} from '@playwright/test';
test('NEXO Select: busca sem acento, seleção, Escape, foco e controle original',async({page})=>{
 await page.goto('/'); await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
 const dialog=page.getByRole('dialog'), native=dialog.locator('select.nexo-select-native').first();
 const trigger=native.locator('..').locator('.nexo-select-trigger');
 await trigger.click(); const search=page.getByRole('combobox',{name:'Buscar opções',exact:true});
 await expect(search).toBeFocused(); await search.fill('poupanca');
 await expect(page.locator('.nexo-select-popup').getByRole('option',{name:'Poupança',exact:true})).toBeVisible();
 await search.press('Enter'); await expect(native).toHaveValue('savings'); await expect(trigger).toContainText('Poupança');
 await expect(native).toBeFocused(); await native.press('ArrowDown'); await search.fill('sem resultado xyz');
 await expect(page.getByText('Nenhuma opção encontrada.')).toBeVisible(); await search.press('Escape');
 await expect(dialog).toBeVisible(); await expect(search).toHaveCount(0); await expect(native).toBeFocused();
 await native.selectOption('transport'); await expect(trigger).toContainText('Transporte');
 await expect(dialog.locator('select.nexo-select-native').nth(1)).toBeDisabled();
});
test('NEXO Select: tipo real da conta e valor preservado',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
 const dialog=page.getByRole('dialog');await dialog.getByLabel('Nome da conta').fill('Carteira sintética');
 await dialog.locator('select.nexo-select-native').first().selectOption('cash');
 await dialog.getByPlaceholder('R$ 0,00').fill('10,00');await dialog.getByRole('button',{name:'Criar conta'}).click();
 await page.getByRole('button',{name:'Novo lançamento',exact:true}).last().click();
 const native=page.getByRole('dialog').locator('select.nexo-select-native').first();const original=await native.inputValue();
 await native.locator('..').locator('.nexo-select-trigger').click();
 const popup=page.locator('.nexo-select-popup');await popup.locator('[data-nexo-search]').fill('carteira sintética');
 const option=popup.getByRole('option').filter({hasText:'Carteira sintética'});
 await expect(option.locator('[data-kind="cash"]')).toBeVisible();await option.click();await expect(native).toHaveValue(original);
});
