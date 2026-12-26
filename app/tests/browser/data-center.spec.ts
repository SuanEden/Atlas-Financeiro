import {createHash} from 'node:crypto';
import {canonicalJson} from '../../src/serialization/canonical-json';
import {cleanInitializationFixture} from '../clean-initialization-fixture';
import {expect,test} from '@playwright/test';
test('central de dados compacta mantém detalhes recolhidos e acessíveis',async({page})=>{
 await page.goto('/');
 if((page.viewportSize()?.width??1280)<761) await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
 await page.getByRole('button',{name:'Central de dados',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Central de dados',exact:true})).toBeVisible();
 await expect(page.locator('.data-center-stats > div')).toHaveCount(3);
 await expect(page.locator('.data-action')).toHaveCount(5);
 await expect(page.locator('.data-action[open]')).toHaveCount(0);
 await page.getByText('Diagnóstico e versões',{exact:true}).click();
 await page.getByRole('button',{name:'Executar diagnóstico local'}).click();
 await expect(page.getByRole('region',{name:'Resultado do diagnóstico'})).toContainText('Estrutura financeira local validada.');
 await page.getByText('Histórico de atualizações',{exact:true}).click();
 await expect(page.getByText('v0.11.44',{exact:true})).toBeVisible();
 await page.getByText('Diagnóstico e versões',{exact:true}).click();
 await page.locator('.data-action--export > summary').click();
 await expect(page.getByRole('button',{name:'Baixar backup'})).toBeVisible();
 if((page.viewportSize()?.width??1280)<761)await page.getByRole('dialog').getByRole('button',{name:'Fechar',exact:true}).click();else await page.locator('.data-action--export > summary').click();
 await expect(page.getByRole('button',{name:'Baixar backup'})).toBeHidden();
 await page.locator('.data-action--import > summary').click();
 await expect(page.getByLabel('Arquivo JSON de I2')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('reinicialização permanece bloqueada e arquivo incompatível não altera registros',async({page})=>{await page.goto('/');if((page.viewportSize()?.width??1280)<761)await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();await page.getByRole('button',{name:'Central de dados',exact:true}).click();await page.locator('.data-action--initialization > summary').click();await expect(page.getByText('A aplicação exige uma geração de restauração ativa. Neste ambiente somente a conferência está disponível.')).toBeVisible();await page.getByLabel('Arquivo JSON de configuração inicial').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from('{"format":"atlas-financeiro-package"}')});await expect(page.getByRole('alert')).toContainText('Formato de configuração inicial incompatível');await expect(page.locator('.data-center-stats')).toContainText('0');});

test('configuração inicial válida mantém formulário vertical e ensaio acessível sem alterar a base',async({page})=>{
 await page.goto('/');
 if((page.viewportSize()?.width??1280)<761)await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();
 await page.getByRole('button',{name:'Central de dados',exact:true}).click();
 await page.locator('.data-action--initialization > summary').click();
 const payload=cleanInitializationFixture();
 const raw=JSON.stringify({...payload,integritySha256:createHash('sha256').update(canonicalJson(payload)).digest('hex')});
 await page.getByLabel('Arquivo JSON de configuração inicial').setInputFiles({name:'configuracao-sintetica.json',mimeType:'application/json',buffer:Buffer.from(raw)});
 const panel=page.locator('.clean-initialization'),preview=panel.locator('.clean-initialization-preview'),button=panel.getByRole('button',{name:'Ensaiar novos cadastros em base vazia'});
 await expect(preview).toContainText('Integridade e estrutura dos cadastros conferidas');
 await expect(panel.locator('.clean-initialization-stats > div')).toHaveCount(7);
 await expect(button).toBeEnabled();
 const geometry=await panel.evaluate(el=>{
  const outer=el.getBoundingClientRect(),children=Array.from(el.children).map(c=>c.getBoundingClientRect()).filter(r=>r.width>0&&r.height>0);
  const btn=el.querySelector('.clean-initialization-run')!.getBoundingClientRect();
  return {vertical:children.every((r,i)=>i===0||r.top>=children[i-1]!.bottom-1),contained:children.every(r=>r.left>=outer.left-1&&r.right<=outer.right+1),buttonWidth:btn.width,buttonHeight:btn.height,overflow:document.documentElement.scrollWidth>innerWidth};
 });
 expect(geometry.vertical).toBe(true);expect(geometry.contained).toBe(true);expect(geometry.buttonWidth).toBeGreaterThan(160);expect(geometry.buttonHeight).toBeLessThan(110);expect(geometry.overflow).toBe(false);
 await button.click();
 await expect(panel.getByText(/Geração temporária vazia conferida e reaberta/)).toContainText('Nenhuma base ativa foi alterada.');
 await expect(page.locator('.data-center-stats > div').nth(0)).toContainText('0');
 await expect(page.locator('.data-center-stats > div').nth(1)).toContainText('0');
});
