import {expect,test} from '@playwright/test';
test('Início no celular responde quanto posso gastar e guarda o resto no relatório completo',async({page},testInfo)=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta de exemplo');
  await page.getByPlaceholder('R$ 0,00').fill('900,00');
  await page.getByRole('button',{name:'Criar conta'}).click();
  await page.getByRole('button',{name:'Dispensar mensagem'}).click();
  const summary=page.locator('.mobile-home');
  if(testInfo.project.name!=='mobile-edge'){
    await expect(page.locator('.dashboard-balance')).toBeVisible();await expect(summary).toHaveCount(0);return;
  }
  await expect(summary.getByRole('region',{name:'Quanto posso gastar no mês'})).toContainText('R$ 900,00');
  await expect(summary.getByRole('region',{name:'Seu mês até agora'})).toBeVisible();
  await expect(page.locator('.dashboard-balance')).toBeHidden();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  await summary.getByRole('button',{name:'Relatório do mês'}).click();
  const report=page.getByRole('dialog',{name:'Relatório do mês'});
  await expect(report).toContainText('comparados com os dias');
  await report.getByRole('button',{name:/Fechar/}).first().click();await expect(report).toHaveCount(0);
  await summary.getByRole('button',{name:'Montar minha divisão'}).click();
  const split=page.getByRole('dialog',{name:'Dividir o dinheiro'});
  await split.getByLabel(/Quanto você recebe/).fill('3.000,00');
  await split.getByRole('button',{name:'Mais em Lazer'}).click();
  await expect(split.getByRole('status')).toHaveText('Passou 5% do total');
  await split.getByRole('button',{name:'Menos em Pagar dívidas'}).click();
  await split.getByRole('button',{name:'Salvar divisão'}).click();await expect(split).toHaveCount(0);
  const card=summary.getByRole('region',{name:'Como dividir seu dinheiro'});
  await expect(card).toContainText('Lazer · 20%');await expect(card).toContainText('R$ 600,00');
  await expect(summary.getByRole('region',{name:'Suas metas'})).toContainText('nenhuma cadastrada');
  await expect(summary.getByRole('region',{name:'Suas metas'})).toContainText('Reserva de R$ 4.500,00');
  await page.reload();await expect(card).toContainText('Lazer · 20%');
  await page.getByRole('button',{name:/Ver relatório completo/}).click();
  await expect(page.locator('.dashboard-balance')).toBeVisible();await expect(summary).toHaveCount(0);
  await page.getByRole('button',{name:'Voltar ao resumo'}).click();
  await expect(summary).toBeVisible();
});
