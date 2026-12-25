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
  await page.getByRole('button',{name:/Ver relatório completo/}).click();
  await expect(page.locator('.dashboard-balance')).toBeVisible();await expect(summary).toHaveCount(0);
  await page.getByRole('button',{name:'Voltar ao resumo'}).click();
  await expect(summary).toBeVisible();
});
