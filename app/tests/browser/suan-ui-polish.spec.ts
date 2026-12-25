import {openFullReport} from './full-report';
import { expect, test } from '@playwright/test';

test('dashboard prioriza saldo, respeita ordem de leitura e confirma alterações', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Visão geral', exact: true })).toBeVisible();

  const hero = page.locator('.dashboard-balance');
  const management = page.locator('.management-summary');
  const result = page.locator('.dashboard-realized');
  await expect(hero).toBeVisible();
  const positions = await page.evaluate(() => ['.dashboard-balance', '.dashboard-realized', '.money-summary', '.management-summary'].map(selector => document.querySelector(selector)!.getBoundingClientRect().top));
  expect(positions).toEqual([...positions].sort((a, b) => a - b));
  expect(await hero.evaluate(element => element.compareDocumentPosition(document.querySelector('.management-summary')!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();

  await page.getByRole('button', { name: 'Criar minha primeira conta' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Nome da conta').fill('Conta fictícia SUAN');
  await dialog.getByPlaceholder('R$ 0,00').fill('125,00');
  await dialog.getByRole('button', { name: 'Criar conta' }).click();
  const feedback = page.locator('.nexo-feedback');
  await expect(feedback.getByRole('status')).toHaveText('Conta salva neste dispositivo.');
  await expect(feedback).toBeVisible();
  await feedback.getByRole('button', { name: 'Dispensar mensagem' }).click();
  await expect(feedback).toHaveCount(0);
  await openFullReport(page);
  await expect(page.getByText('R$ 125,00').first()).toBeVisible();

  for (const theme of ['dark', 'light'] as const) {
    if (theme === 'light') await page.getByRole('button', { name: 'Usar tema claro' }).click();
    await expect(page.locator('.app-shell')).toHaveAttribute('data-theme', theme);
    await expect(result).toBeVisible();
    await expect(management).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
    const metricStyles = await page.locator('.dashboard-realized .flow-band strong .nexo-animated-metric, .money-summary strong .nexo-animated-metric, .management-summary strong .nexo-animated-metric').evaluateAll(elements => elements.map(element => {
      const parent = getComputedStyle(element.parentElement!);
      const metric = getComputedStyle(element);
      return { sameSize: parent.fontSize === metric.fontSize, sameColor: parent.color === metric.color };
    }));
    expect(metricStyles.length).toBeGreaterThan(3);
    expect(metricStyles.every(metric => metric.sameSize && metric.sameColor)).toBeTruthy();
    const box = await page.locator('.dashboard-quick-actions button').first().boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.width).toBeGreaterThanOrEqual(44);
  }
  await page.reload();
  await openFullReport(page);
  await expect(page.getByText('R$ 125,00').first()).toBeVisible();
  expect(errors).toEqual([]);
});
