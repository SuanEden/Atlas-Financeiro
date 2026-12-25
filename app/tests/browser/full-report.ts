import type {Page} from '@playwright/test';
/** No celular o Início abre resumido; o painel completo fica a um toque. */
export async function openFullReport(page:Page){
  if((page.viewportSize()?.width??1280)<=760)await page.getByRole('button',{name:/Ver relatório completo/}).click();
}
