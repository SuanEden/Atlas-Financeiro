import { expect, test, type Page } from '@playwright/test';

async function openMore(page:Page){
  await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
}
async function openMoreDestination(page:Page,destination:'Contas'|'Categorias'|'Central de dados'|'Investimentos'|'Planejamento'){
  await openMore(page);
  if(destination==='Investimentos'||destination==='Planejamento'){
    await page.locator('.more-menu > button').filter({hasText:destination}).click();
  }else{
    await page.locator('.more-menu').getByRole('button',{name:destination,exact:true}).click();
  }
}
async function expectNoMobileOverflow(page:Page,label:string){
  const metrics=await page.evaluate(()=>{
    const width=document.documentElement.clientWidth;
    const selectors=['.topbar','.page-content','.bottom-nav','.dialog-sheet','.cloud-hub','.cloud-hub-section','.mobile-settings-tabs'];
    const outside=[...document.querySelectorAll<HTMLElement>(selectors.join(','))].filter(element=>{
      const rect=element.getBoundingClientRect();
      return rect.left < -1 || rect.right > width+1;
    }).map(element=>element.className);
    const overflowNodes=[...document.querySelectorAll<HTMLElement>('body *')].filter(element=>{const rect=element.getBoundingClientRect();return rect.width>0&&(rect.right>width+1||rect.left < -1);}).map(element=>{const rect=element.getBoundingClientRect();return {tag:element.tagName,className:typeof element.className==='string'?element.className:'',id:element.id,right:Math.round(rect.right),left:Math.round(rect.left),width:Math.round(rect.width),parent:element.parentElement?.className??''};}).sort((a,b)=>b.right-a.right).slice(0,16);
    return {width,scrollWidth:document.documentElement.scrollWidth,outside,overflowNodes};
  });
  expect(metrics.scrollWidth, label+' document width; overflow nodes: '+JSON.stringify(metrics.overflowNodes)).toBeLessThanOrEqual(metrics.width+1);
  expect(metrics.outside, label+' clipped layout elements').toEqual([]);
}

for(const width of [320,360,390,430])test('todas as áreas principais sem rolagem horizontal em '+width+' px',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='mobile-edge','Somente interface móvel');
  await page.setViewportSize({width,height:844});
  await page.goto('/');
  const nav=page.getByRole('navigation',{name:'Navegação móvel'});
    await nav.getByRole('button',{name:'Início',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Visão geral',exact:true})).toBeVisible();
    await expectNoMobileOverflow(page,'Início '+width);
    await nav.getByRole('button',{name:'Gastos',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Movimentações',exact:true})).toBeVisible();
    await expectNoMobileOverflow(page,'Movimentações '+width);
    await openMoreDestination(page,'Contas');
    await expect(page.getByRole('heading',{name:'Contas',exact:true})).toBeVisible();
    await expectNoMobileOverflow(page,'Contas '+width);
    await openMoreDestination(page,'Investimentos');
    await expect(page.getByRole('heading',{name:'Investimentos',exact:true})).toBeVisible();
    await expectNoMobileOverflow(page,'Investimentos '+width);
    await openMoreDestination(page,'Planejamento');
    await expect(page.getByRole('heading',{name:'Planejamento financeiro',exact:true})).toBeVisible();
    await expectNoMobileOverflow(page,'Planejamento '+width);
    await page.getByRole('tab',{name:'Crédito',exact:true}).click();
    await page.getByRole('tab',{name:'Dívidas',exact:true}).click();
    await expect(page.getByRole('region',{name:'Compromissos do mês'})).toBeVisible();
    await expectNoMobileOverflow(page,'Dívidas '+width);
    await page.getByRole('tab',{name:'Crédito',exact:true}).click();
    await page.getByRole('tab',{name:'Cartões',exact:true}).click();
    await expectNoMobileOverflow(page,'Cartões '+width);
    await openMoreDestination(page,'Categorias');
    await expect(page.getByRole('heading',{name:'Categorias',exact:true})).toBeVisible();
    await expectNoMobileOverflow(page,'Categorias '+width);
    await openMoreDestination(page,'Central de dados');
    await expect(page.getByRole('heading',{name:'Central de dados',exact:true})).toBeVisible();
    await expectNoMobileOverflow(page,'Central de dados '+width);
});

test('formulários e biblioteca de categorias continuam utilizáveis em 320 px',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='mobile-edge','Somente interface móvel');
  await page.goto('/');
  await page.setViewportSize({width:320,height:844});
  await openMoreDestination(page,'Contas');
  await page.getByRole('button',{name:'Nova conta'}).click();
  const accountDialog=page.getByRole('dialog');
  await expect(accountDialog).toBeVisible();
  const accountBounds=await accountDialog.boundingBox();
  expect(accountBounds?.x).toBeGreaterThanOrEqual(-1);
  expect(accountBounds?.width).toBeLessThanOrEqual(320);
  await accountDialog.getByLabel('Nome da conta').fill('Conta móvel');
  await accountDialog.getByRole('button',{name:'Criar conta'}).click();
  await expect(accountDialog).toHaveCount(0);

  await openMoreDestination(page,'Categorias');
  await page.getByRole('button',{name:/^Biblioteca de categorias/}).click();
  const library=page.getByRole('dialog');
  await library.getByRole('button',{name:/^Alimentação/}).click();
  await library.getByLabel('Mercado',{exact:true}).check();
  await expect(library.getByLabel('Alimentação',{exact:true})).toBeChecked();
  await library.getByRole('button',{name:/^Conferir e adicionar/}).click();
  await expect(library.getByRole('button',{name:/^Adicionar \(/})).toBeDisabled();
  await expect(library.getByRole('region',{name:'Prévia de categorias'})).toContainText('2 novas');
  await library.getByLabel('Conferi a prévia e tenho uma cópia atualizada').check();
  await library.getByRole('button',{name:/^Adicionar \(/}).click();
  await expect(library.getByRole('status')).toContainText('categorias adicionadas');
  await library.getByRole('button',{name:'Fechar'}).click();
  await expect(page.locator('.categories-center')).toContainText('Alimentação');
  await expect(page.locator('.categories-center')).toContainText('Mercado');
  const rowHeights=await page.locator('.nx-cat-list .nx-item').evaluateAll(elements=>elements.map(element=>element.getBoundingClientRect().height));
  expect(rowHeights.length).toBeGreaterThan(0);
  expect(rowHeights.every(height=>height>=44)).toBe(true);
  await expectNoMobileOverflow(page,'Biblioteca de categorias');

  await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Novo lançamento'}).click();
  const transactionDialog=page.getByRole('dialog');
  await expect(transactionDialog).toBeVisible();
  const transactionBounds=await transactionDialog.boundingBox();
  expect(transactionBounds?.x).toBeGreaterThanOrEqual(-1);
  expect(transactionBounds?.width).toBeLessThanOrEqual(320);
  const inputFont=await transactionDialog.getByLabel('Valor em reais').evaluate(element=>getComputedStyle(element).fontSize);
  expect(Number.parseFloat(inputFont)).toBeGreaterThanOrEqual(16);
  await expectNoMobileOverflow(page,'Formulário de lançamento');
  await page.keyboard.press('Escape');
  await expect(transactionDialog).toHaveCount(0);
});

test('Nexo mobile usa cartão integrado e mantém destino externo',async({page},testInfo)=>{
 test.skip(testInfo.project.name!=='mobile-edge','Somente interface móvel');
 await page.goto('/');
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844});
  await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Início',exact:true}).click();
  const link=page.locator('.dashboard-mobile-tool');
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('target','_blank');
  await expect(link).toHaveAttribute('href',/^https:\/\/suaneden\.github\.io\/nexo-app\//);
  const bounds=await link.boundingBox();
  expect(bounds?.height).toBeGreaterThanOrEqual(44);
  await expectNoMobileOverflow(page,'Nexo '+width);
  await openMore(page);
  const menuLink=page.locator('.more-menu-tool');
  await expect(menuLink).toBeVisible();
  await expect(menuLink).toHaveAttribute('href',/^https:\/\/suaneden\.github\.io\/nexo-app\//);
  await expectNoMobileOverflow(page,'Nexo menu '+width);
 }
});
