import type {Page,TestInfo} from '@playwright/test';

/* No celular as ações de um lançamento ou de uma conta ficam na janela que abre ao tocar nele. */
export const isPhone=(info:TestInfo)=>info.project.name==='mobile-edge';
export async function openItem(page:Page,info:TestInfo,title:string){
  if(!isPhone(info))return;
  await page.locator('.nx-item').filter({has:page.getByText(title,{exact:true})}).click();
}
export async function closeItem(page:Page,info:TestInfo){
  if(!isPhone(info))return;
  await page.getByRole('dialog').getByRole('button',{name:'Fechar'}).click();
}
export async function openFilters(page:Page,info:TestInfo){
  if(!isPhone(info))return page.getByRole('region',{name:'Encontrar movimentações'});
  const panel=page.getByRole('region',{name:'Filtros'});
  if(!await panel.count())await page.getByRole('button',{name:'Filtros',exact:true}).click();
  return panel;
}
