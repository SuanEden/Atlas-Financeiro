import { expect, test } from '@playwright/test';

test('logo abre diálogo de compartilhamento com URL oficial, QR local e cópia', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async (value: string) => { sessionStorage.setItem('atlas-share-test', value); }
    }});
  });
  const external: string[] = [];
  page.on('request', request => {
    if (!/^(localhost|127\.0\.0\.1)$/.test(new URL(request.url()).hostname)) external.push(request.url());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible();
  await expect(page.locator('.topbar .device-status')).toHaveCount(0);
  const brand = page.getByRole('button', { name: 'Compartilhar Atlas Financeiro', exact: true });
  await expect(brand).toBeVisible();
  await brand.click();
  const dialog = page.getByRole('dialog', { name: 'Compartilhar' });
  await expect(dialog).toBeVisible();
  const input = dialog.getByRole('textbox', { name: 'Endereço para compartilhar' });
  await expect(input).toHaveValue('https://suaneden.github.io/Atlas-Financeiro/');
  await expect(input).toHaveAttribute('readonly', '');
  await expect(dialog.getByRole('img', { name: 'QR Code para abrir Atlas Financeiro' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Copiar link' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Link copiado.');
  expect(await page.evaluate(() => sessionStorage.getItem('atlas-share-test'))).toBe('https://suaneden.github.io/Atlas-Financeiro/');
  await dialog.getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(brand).toBeFocused();
  await page.getByRole('button', { name: 'Usar tema claro' }).click();
  await brand.click();
  await expect(dialog.getByRole('img', { name: 'QR Code para abrir Atlas Financeiro' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(external).toEqual([]);
});

test('sem clipboard, mantém link selecionável e orienta a cópia manual', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async () => { throw new Error('Denied'); }
    }});
    Object.defineProperty(document, 'execCommand', { configurable: true, value: () => false });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Compartilhar Atlas Financeiro', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Compartilhar' });
  await dialog.getByRole('button', { name: 'Copiar link' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Selecione e copie o link acima.');
  await expect(dialog.getByRole('textbox')).toBeFocused();
});
