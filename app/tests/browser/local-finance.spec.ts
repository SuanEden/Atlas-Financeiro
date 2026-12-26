import { expect, test, type Page, type TestInfo } from '@playwright/test';
import {isPhone,openItem,closeItem} from './phone-lists';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function navigate(page: Page, testInfo: TestInfo, destination: 'Início' | 'Movimentações' | 'Contas' | 'Categorias' | 'Backup') {
  if (testInfo.project.name === 'mobile-edge' && destination === 'Movimentações') {
    await page.getByRole('button', { name: 'Gastos', exact: true }).click();
    return;
  }
  if (testInfo.project.name === 'mobile-edge' && (destination === 'Categorias' || destination === 'Backup' || destination === 'Contas')) {
    await page.getByRole('button', { name: 'Mais', exact: true }).click();
    await page.getByRole('button', { name: destination === 'Backup' ? 'Central de dados' : destination, exact: true }).click();
    return;
  }
  if (destination === 'Backup') await page.getByRole('button',{name:'Central de dados',exact:true}).click();
  else await page.getByRole('navigation', { name: testInfo.project.name === 'mobile-edge' ? 'Navegação móvel' : 'Navegação principal' }).getByRole('button', { name: destination, exact: true }).click();
}

test('conta, categoria, despesa, correção e backup sobrevivem à recarga', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text());
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Criar minha primeira conta' }).click();
  await page.getByLabel('Nome da conta').fill('Conta de teste');
  await page.getByPlaceholder('R$ 0,00').fill('50,00');
  await page.screenshot({ path: join(tmpdir(), `atlas-i2-account-${testInfo.project.name}.png`), fullPage: false });
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByText('R$ 50,00').first()).toBeVisible();

  await navigate(page, testInfo, 'Categorias');
  await page.getByRole('button', { name: 'Nova categoria' }).click();
  await page.getByLabel('Nome').fill('Mercado de teste');
  await page.screenshot({ path: join(tmpdir(), `atlas-i2-category-${testInfo.project.name}.png`), fullPage: false });
  await page.getByRole('dialog').getByRole('button', { name: 'Criar categoria' }).click();
  await expect(page.getByText('Mercado de teste')).toBeVisible();

  await page.getByRole('button', { name: 'Novo lançamento' }).last().click();
  const transactionDialog = page.getByRole('dialog');
  await transactionDialog.getByLabel('Valor em reais').fill('18,00');
  await expect(transactionDialog.getByRole('combobox').first()).not.toHaveValue('');
  {const chip=transactionDialog.getByRole('group',{name:'Categoria'}).getByRole('button',{name:'Mercado de teste',exact:true});if(await chip.count())await chip.click();else await await transactionDialog.getByRole('combobox').nth(1).selectOption({ label: 'Mercado de teste' });}
  await transactionDialog.getByLabel(/Descrição/).fill('Compra de teste');
  await page.screenshot({ path: join(tmpdir(), `atlas-i2-form-${testInfo.project.name}.png`), fullPage: true });
  await transactionDialog.getByRole('button', { name: /^Salvar (lançamento|despesa|receita|transferência|previsão)$/ }).click();

  await navigate(page, testInfo, 'Início');
  await expect(page.getByText('R$ 32,00').first()).toBeVisible();
  await page.reload();
  await expect(page.getByText('R$ 32,00').first()).toBeVisible();

  await navigate(page, testInfo, 'Movimentações');
  await expect(page.getByText('Compra de teste').first()).toBeVisible();
  await openItem(page,testInfo,'Compra de teste');
  await page.getByRole('button', { name: 'Editar' }).click();
  await page.getByLabel('Valor em reais').fill('20,00');
  await page.getByRole('button', { name: 'Salvar correção' }).click();
  const correctedPurchase = page.locator('.history-row').filter({ has: page.locator('.movement-main strong').getByText('Compra de teste', { exact: true }) });
  await openItem(page,testInfo,'Compra de teste');
  await expect(correctedPurchase).toHaveCount(1);
  await expect(correctedPurchase.locator('.movement-amount')).toContainText('R$ 20,00');
  await expect(correctedPurchase.getByText('Estorno: Compra de teste')).toBeHidden();
  const historyButton = correctedPurchase.getByRole('button', { name: /Histórico de alterações de/ });
  await expect(historyButton).toHaveAttribute('data-tooltip', 'Histórico de alterações (2)');
  await expect(correctedPurchase.locator('.movement-name-line').getByRole('button', { name: /Histórico de alterações/ })).toHaveCount(1);
  await expect(correctedPurchase.locator('.movement-amount').getByRole('button')).toHaveCount(0);
  await historyButton.hover();
  await expect(historyButton).toHaveCSS('visibility', 'visible');
  await expect(historyButton).toHaveAttribute('aria-expanded', 'false');
  await historyButton.click();
  await expect(historyButton).toHaveAttribute('aria-expanded', 'true');
  await expect(correctedPurchase.getByText('Estorno: Compra de teste')).toBeVisible();
  await expect(correctedPurchase.locator('.movement-history li')).toHaveCount(2);
  await closeItem(page,testInfo);

  await navigate(page, testInfo, 'Início');
  await expect(page.getByText('R$ 30,00').first()).toBeVisible();
  await page.screenshot({ path: join(tmpdir(), `atlas-i2-dashboard-${testInfo.project.name}.png`), fullPage: true });

  await navigate(page, testInfo, 'Backup');
  await page.screenshot({ path: join(tmpdir(), `atlas-i2-backup-${testInfo.project.name}.png`), fullPage: false });
  const downloadPromise = page.waitForEvent('download');
  await (page.locator('.data-action--export:not([open]) > summary').count().then(async count=>{if(count)await page.locator('.data-action--export > summary').click();}).then(()=>page.getByRole('button', { name: 'Baixar backup' }).click()));
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^atlas-financeiro-backup-\d{4}-\d{2}-\d{2}\.json$/);
  expect(errors).toEqual([]);
});

test('transferência para reserva mantém o total entre contas', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.getByRole('button', { name: 'Criar minha primeira conta' }).click();
  await page.getByLabel('Nome da conta').fill('Conta livre');
  await page.getByPlaceholder('R$ 0,00').fill('50,00');
  await page.getByRole('button', { name: 'Criar conta' }).click();

  await navigate(page, testInfo, 'Contas');
  await page.getByRole('button', { name: 'Nova conta' }).click();
  const accountDialog = page.getByRole('dialog');
  await accountDialog.getByLabel('Nome da conta').fill('Reserva de teste');
  await accountDialog.getByRole('combobox').nth(1).selectOption('reserved');
  // A reserved account must be explicitly reconciled before its saldo counts.
  await accountDialog.getByPlaceholder('R$ 0,00').fill('0,00');
  await accountDialog.getByRole('button', { name: 'Criar conta' }).click();

  await page.getByRole('button', { name: /Transferir ou (separar reserva|guardar)/ }).click();
  const transactionDialog = page.getByRole('dialog');
  await transactionDialog.getByRole('button', { name: /^Transfer(ência|ir)$/ }).click();
  await transactionDialog.getByLabel('Valor em reais').fill('10,00');
  await transactionDialog.getByRole('combobox').nth(0).selectOption({ label: 'Conta livre' });
  await transactionDialog.getByRole('combobox').nth(1).selectOption({ label: 'Reserva de teste' });
  await transactionDialog.getByRole('button', { name: /^Salvar (lançamento|despesa|receita|transferência|previsão)$/ }).click();

  await navigate(page, testInfo, 'Início');
  const summary = page.getByLabel('Resumo dos saldos');
  await expect(summary).toContainText('R$ 40,00');
  await expect(summary).toContainText('R$ 10,00');
  await expect(summary).toContainText('R$ 50,00');
});


test('conta e categoria sem dependências podem ser editadas e excluídas com confirmação', async ({page},testInfo) => {
  await page.goto('/');
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta antiga');
  await page.getByRole('dialog').getByRole('button',{name:'Criar conta'}).click();

  await navigate(page,testInfo,'Contas');
  const card=page.locator('.account-card').filter({hasText:'Conta antiga'});
  await openItem(page,testInfo,'Conta antiga');
  await card.getByRole('button',{name:'Editar'}).click();
  await page.getByRole('dialog').getByLabel('Nome').fill('Conta renomeada');
  await page.getByRole('dialog').getByRole('button',{name:'Salvar alterações'}).click();
  await openItem(page,testInfo,'Conta renomeada');
  await expect(page.locator('.account-card')).toContainText('Conta renomeada');
  await page.locator('.account-card').getByRole('button',{name:'Excluir'}).click();
  await expect(page.getByRole('dialog')).toContainText('Conta renomeada');
  await page.getByRole('dialog').getByRole('button',{name:'Confirmar exclusão'}).click();
  await expect(page.getByText('Crie sua primeira conta')).toBeVisible();

  await navigate(page,testInfo,'Categorias');
  await page.getByRole('button',{name:'Nova categoria'}).click();
  await page.getByRole('dialog').getByLabel('Nome').fill('Categoria antiga');
  await page.getByRole('dialog').getByRole('button',{name:'Criar categoria'}).click();
  const phone=testInfo.project.name==='mobile-edge';
  if(phone)await page.getByRole('button',{name:/^Categoria antiga/}).click();
  await (phone?page.getByRole('dialog'):page.locator('.category-list')).getByRole('button',{name:'Editar'}).click();
  await page.getByRole('dialog').getByLabel('Nome').fill('Categoria renomeada');
  await page.getByRole('dialog').getByRole('button',{name:'Salvar alterações'}).click();
  await expect(page.locator('.categories-center')).toContainText('Categoria renomeada');
  if(phone)await page.getByRole('button',{name:/^Categoria renomeada/}).click();
  await (phone?page.getByRole('dialog'):page.locator('.category-list')).getByRole('button',{name:'Excluir'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Confirmar exclusão'}).click();
  await expect(page.getByText(phone?'Categorias são opcionais':'Nenhuma categoria criada')).toBeVisible();

  await page.reload();
  await navigate(page,testInfo,'Categorias');
  await expect(page.getByText(phone?'Categorias são opcionais':'Nenhuma categoria criada')).toBeVisible();
});

test('reclassificação local preserva valor e não cria estorno',async({page},testInfo)=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
 await page.getByLabel('Nome da conta').fill('Conta reclassificação');
 await page.getByPlaceholder('R$ 0,00').fill('100,00');
 await page.getByRole('button',{name:'Criar conta'}).click();
 await navigate(page,testInfo,'Categorias');
 await page.getByRole('button',{name:'Nova categoria'}).click();
 await page.getByLabel('Nome').fill('Categoria de revisão');
 await page.getByRole('dialog').getByRole('button',{name:'Criar categoria'}).click();
 await page.getByRole('button',{name:'Novo lançamento'}).last().click();
 const dialog=page.getByRole('dialog');
 await dialog.getByLabel('Valor em reais').fill('20,00');
 await dialog.getByLabel(/Descrição/).fill('Despesa reclassificável');
 await dialog.getByRole('button',{name:/^Salvar (lançamento|despesa|receita|transferência|previsão)$/}).click();
 await navigate(page,testInfo,'Movimentações');
 const row=page.locator('.history-row').filter({has:page.getByText('Despesa reclassificável',{exact:true})});
 await openItem(page,testInfo,'Despesa reclassificável');
 await row.getByRole('button',{name:'Alterar categoria'}).click();
 if(isPhone(testInfo)){await dialog.getByRole('button',{name:'Categoria de revisão'}).click();await dialog.getByRole('button',{name:'Salvar',exact:true}).click();}
 else{await dialog.getByRole('combobox').selectOption({label:'Categoria de revisão'});
 await dialog.getByRole('button',{name:'Salvar classificação'}).click();}
 await expect(dialog).toHaveCount(0);
 await openItem(page,testInfo,'Despesa reclassificável');
 await expect(row).toContainText('Categoria de revisão');
 await expect(row.locator('.movement-amount')).toContainText('R$ 20,00');
 await expect(row.getByRole('button',{name:/Histórico de alterações/})).toHaveCount(0);
 await closeItem(page,testInfo);
 await page.reload();await navigate(page,testInfo,'Movimentações');
 await openItem(page,testInfo,'Despesa reclassificável');
 await expect(row).toContainText('Categoria de revisão');
 await closeItem(page,testInfo);
 await navigate(page,testInfo,'Início');
 await expect(page.getByText('R$ 80,00').first()).toBeVisible();
});
