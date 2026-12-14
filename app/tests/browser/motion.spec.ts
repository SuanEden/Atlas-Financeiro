import {expect,test} from '@playwright/test';

test('motion compartilhado respeita tema, movimento reduzido e a abertura compacta',async({page})=>{
 await page.setViewportSize({width:1280,height:900});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/');
 const shell=page.locator('.app-shell');
 await expect(shell).toHaveAttribute('data-theme','dark');
 await expect(page.getByRole('heading',{name:'Visão geral',exact:true})).toBeVisible();
 const workspace=page.locator('.workspace');
 await expect(workspace).toHaveCSS('animation-name','none');
 await expect(page.locator('.page-heading h1').first()).toBeVisible();
 await expect(page.locator('.atlas-startup-shell')).toBeHidden();
 await page.getByRole('button',{name:'Usar tema claro'}).click();
 await expect(shell).toHaveAttribute('data-theme','light');
 await expect(page.locator('html')).not.toHaveAttribute('data-nexo-theme-transition','true');
 await page.emulateMedia({reducedMotion:'no-preference'});
 await expect(workspace).toHaveCSS('animation-name','nexo-ambient');
 await page.getByRole('button',{name:'Usar tema escuro'}).click();
 await expect(shell).toHaveAttribute('data-theme','dark');
 await expect(page.locator('html')).not.toHaveAttribute('data-nexo-theme-transition','true');
 expect(await shell.evaluate(el=>getComputedStyle(el).getPropertyValue('--accent').trim().toLowerCase())).toBe('#a6ff00');
 await expect(page.locator('.atlas-opening')).toHaveCount(0);
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(workspace).toHaveCSS('animation-name','none');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('os cartões mantêm dados reais, foco e alinhamento no movimento reduzido',async({page})=>{
 await page.setViewportSize({width:1280,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/?test=1');
 await page.getByRole('button',{name:'Criar minha primeira conta'}).click();
 await page.getByLabel('Nome da conta').fill('Conta sintética motion');
 await page.getByPlaceholder('R$ 0,00').fill('100,00');
 await page.getByRole('button',{name:'Criar conta'}).click();
 await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Contas',exact:true}).click();
 const account=page.locator('.account-card').filter({hasText:'Conta sintética motion'});
 await expect(account).toBeVisible();
 await expect(account.locator('.nexo-animated-metric')).toHaveText(/100,00/);
 await expect(account).toHaveCSS('animation-name','none');
 await expect(account).toHaveCSS('transition-duration','0s');
 await account.getByRole('button',{name:'Editar'}).focus();
 await expect(account.getByRole('button',{name:'Editar'})).toBeFocused();
});

test('transições de navegação e seleção usam a camada compartilhada',async({page})=>{
 await page.setViewportSize({width:1280,height:900});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.goto('/');
 const nav=page.getByRole('navigation',{name:'Navegação principal'});
 await nav.getByRole('button',{name:'Contas',exact:true}).click();
 const icon=nav.getByRole('button',{name:'Contas',exact:true}).locator('svg');
 await expect(icon).toHaveCSS('animation-name','nexo-nav-arrive');
 await expect(nav.getByRole('button',{name:'Contas',exact:true})).toHaveAttribute('aria-current','page');
 await nav.getByRole('button',{name:'Investimentos',exact:true}).click();
 await page.getByRole('tab',{name:'Planejamento de investimentos',exact:true}).click();
 const selected=page.getByRole('tab',{name:'Planejamento de investimentos',exact:true});
 await expect(selected).toHaveAttribute('aria-selected','true');
 await expect(selected).toHaveCSS('animation-name','nexo-selection-glow');
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(selected).toHaveCSS('animation-name','none');
 await expect(page).toHaveTitle('NEXO Bank');
});
