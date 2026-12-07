import {expect,test} from '@playwright/test';
test('backup automático criptografado mantém cópia ao navegar e pausa ao recarregar',async({page})=>{
 test.setTimeout(90_000);
 await page.goto('/?test=1');
 async function open(){if((page.viewportSize()?.width??1280)<761)await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Mais',exact:true}).click();await page.getByRole('button',{name:'Central de dados',exact:true}).click();}
 await open();
 const panel=page.getByRole('region',{name:'Cópias automáticas criptografadas'});
 await panel.getByText('Backup automático criptografado',{exact:true}).click();
 await panel.getByLabel('Senha das cópias automáticas',{exact:true}).fill('senha-sintetica-2026');
 await panel.getByLabel('Confirmar senha das cópias automáticas',{exact:true}).fill('senha-sintetica-2026');
 await panel.getByRole('checkbox').check();
 await panel.getByRole('button',{name:'Ativar backup automático nesta sessão'}).click();
 await expect(panel.getByText('Cópia automática criptografada e conferida.')).toBeVisible({timeout:20_000});
 await expect(panel.getByRole('button',{name:'Baixar cópia automática'})).toHaveCount(1);
 const download=page.waitForEvent('download');await panel.getByRole('button',{name:'Baixar cópia automática'}).click();expect((await download).suggestedFilename()).toMatch(/^atlas-backup-automatico-/);
 await page.getByRole('button',{name:'Início',exact:true}).click();await open();
 await expect(panel.getByText('Ativo nesta sessão',{exact:true})).toBeVisible();
 await page.reload({waitUntil:'domcontentloaded'});await open();await panel.getByText('Backup automático criptografado',{exact:true}).click();
 await expect(panel.getByText('Desativado nesta sessão',{exact:true})).toBeVisible();
 await expect(panel.getByRole('button',{name:'Baixar cópia automática'})).toHaveCount(1);
});
