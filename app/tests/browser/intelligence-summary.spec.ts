import { expect, test } from '@playwright/test';

test('Inteligência NEXO mantém os controles disponíveis em um painel recolhido', async ({page}) => {
  await page.goto('/');
  const panel = page.getByRole('region', {name: 'Inteligência NEXO'});
  const summary = panel.locator('.nexo-intelligence-disclosure > summary');
  const manage = panel.getByText('Gerenciar padrões por palavra-chave (0)', {exact: true});
  await expect(summary).toContainText('Sem pendências');
  await expect(manage).toBeHidden();
  await summary.click();
  await expect(manage).toBeVisible();
  expect(await panel.locator('.nexo-intelligence-summary > div').count()).toBe(0);
  await summary.click();
  await expect(manage).toBeHidden();
});
