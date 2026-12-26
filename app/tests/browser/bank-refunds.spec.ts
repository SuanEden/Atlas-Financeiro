import { expect, test } from '@playwright/test';
import {openItem,closeItem,openFilters} from './phone-lists';

test('agrupa estorno parcial sob a compra e encontra o crédito no mês seguinte', async ({page}, info) => {
  await page.goto('/');
  await expect(page.getByRole('button', {name: 'Criar minha primeira conta'})).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('atlas-financeiro:local-owner:v1'))).toMatch(/^[0-9a-f-]{36}$/);
  await page.evaluate(async () => {
    const path = '/tests/browser-harness.ts';
    await (await import(/* @vite-ignore */ path) as typeof import('../browser-harness')).seedBankRefundStatement();
  });
  await page.reload();
  const mobile = info.project.name === 'mobile-edge';
  await page.getByRole('navigation', {name: mobile ? 'Navegação móvel' : 'Navegação principal'})
    .getByRole('button', {name: mobile ? 'Gastos' : 'Movimentações', exact: true}).click();
  const rows = page.locator('.history-row'), entries = mobile ? page.locator('.nx-item') : rows;
  await expect(entries).toHaveCount(2);
  await openItem(page, info, 'Estorno bancário sintético');
  await rows.getByRole('button', {name: 'Vincular estorno', exact: true}).click();
  const dialog = page.getByRole('dialog', {name: 'Vincular estorno bancário'});
  await dialog.getByRole('combobox', {name: 'Compra original'}).selectOption({index: 1});
  await dialog.getByRole('button', {name: 'Confirmar estorno recebido'}).click();
  await expect(entries).toHaveCount(1);
  await openItem(page, info, 'Compra sintética no débito');
  await expect(rows.getByText('Estornada parcialmente')).toBeVisible();
  const credits = rows.getByRole('list', {name: 'Estornos bancários confirmados'});
  await expect(credits.getByText('Estorno bancário sintético')).toBeVisible();
  await expect(credits.getByText(/R\$\s*6,00/)).toBeVisible();
  await closeItem(page, info);
  const filters = await openFilters(page, info);
  await filters.getByRole('button', {name: /^Período das movimentações:/}).click();
  await filters.getByRole('button', {name: 'Personalizado', exact: true}).click();
  await filters.getByLabel('Data inicial').fill('01/02/2026');
  await filters.getByLabel('Data final').fill('28/02/2026');
  await filters.getByRole('button', {name: 'Aplicar período'}).click();
  await page.getByRole('searchbox', {name: 'Buscar'}).fill('Estorno bancário sintético');
  await expect(entries).toHaveCount(1);
  await openItem(page, info, 'Compra sintética no débito');
  await expect(rows.getByText('Compra sintética no débito')).toBeVisible();
  await expect(credits.getByText('Estorno bancário sintético')).toBeVisible();
  await rows.evaluate(element => element.scrollIntoView({block: 'center'}));
  await info.attach('extrato-estorno-parcial', {body: await rows.screenshot({animations: 'disabled'}), contentType: 'image/png'});
});
