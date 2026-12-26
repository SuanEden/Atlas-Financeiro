import {expect,test} from '@playwright/test';

test('tocar ou deslizar nas barras leva ao dia, e o número da versão toca o celeiro',async({page},info)=>{
  test.skip(info.project.name!=='mobile-edge','Fluxo do celular');
  await page.addInitScript(()=>localStorage.setItem('nexo.bank.entrance-off','1'));
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00'));
  await page.goto('/');
  await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
  await page.getByLabel('Nome da conta').fill('Conta sintética barras');
  await page.getByRole('button',{name:'Criar conta'}).click();
  for(const day of [3,5,8,11,14,17]){
    await page.clock.setFixedTime(new Date(2026,11,day,12));
    await page.getByRole('button',{name:'Novo lançamento'}).last().click();
    const form=page.getByRole('dialog');
    await form.getByLabel('Valor em reais').fill(day+',00');
    await form.getByLabel(/Descrição/).fill('Compra no débito|Loja do dia '+day);
    await form.getByRole('button',{name:/^Salvar (lançamento|despesa|receita|transferência|previsão)$/}).click();
    await expect(form).toHaveCount(0);
  }
  await page.clock.setFixedTime(new Date(2026,11,20,12));
  await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Gastos',exact:true}).click();
  const bars=page.getByRole('slider',{name:'Gastos por dia'});
  const box=(await bars.boundingBox())!;
  const x=(day:number)=>box.x+box.width*(day-.5)/20;
  await page.mouse.move(x(17),box.y+box.height/2);await page.mouse.down();
  await page.mouse.move(x(6),box.y+box.height/2,{steps:12});
  await expect(page.locator('.nx-day-tip')).toContainText('06/12');
  await page.mouse.up();
  /* dia sem gasto: para no anterior mais próximo */
  await expect(page.locator('.nx-day[data-date="2026-12-05"]')).toBeInViewport();
  await page.getByRole('button',{name:'Atualizar versão do NEXO Bank'}).click();
  await expect(page.locator('.nexo-granary')).toBeVisible();
  await page.locator('.nexo-granary').click();
  await expect(page.locator('.nexo-granary')).toHaveCount(0);
});
