import {expect,it} from 'vitest';
import {cleanupPlan} from './temporary-cleanup';
import type {LocalFinancialState,FinancialEvent} from '../domain';
it('protege importações, saldos, vínculos bancários e categorias ancestrais, mesmo após edição manual',()=>{
 const userId='owner',other='other';
 const event=(id:string,source:FinancialEvent['source'],categoryId:string,extra:Partial<FinancialEvent>={}):FinancialEvent=>({id,userId,source,categoryId,kind:'expense',status:'confirmed',certainty:'confirmed',amountCents:10n,accountId:'real',description:id,competenceDate:'2026-12-08',...extra});
 const state:LocalFinancialState={events:[event('import','import','bank'),event('edited','manual','editedcat',{replacesEventId:'import'}),event('opening','opening_balance','bank'),event('linked','manual','bank'),event('manual','manual','testcat'),event('foreign','manual','testcat',{userId:other}),event('old','manual','testcat'),event('reversal','manual','testcat',{reversesEventId:'old'})],categories:[{id:'parent',userId,name:'Pai',kind:'expense'},{id:'bank',userId,name:'Banco',kind:'expense',parentId:'parent'},{id:'editedcat',userId,name:'Editada',kind:'expense'},{id:'testcat',userId,name:'Teste',kind:'expense'}],accounts:[{id:'real',userId,name:'Nubank',kind:'digital',availability:'free'},{id:'empty',userId,name:'Teste celular',kind:'checking',availability:'free'},{id:'connected',userId,name:'Teste vinculado',kind:'checking',availability:'free'}],settlements:[{id:'settlement',userId,eventId:'manual',amountCents:10n,paymentDate:'2026-12-08',settlementDate:'2026-12-08'}],postings:[],outbox:[]};
 const p=cleanupPlan(state,userId,{eventIds:['linked'],accountIds:['connected']});
 expect(p.manual).toEqual(['manual']);expect(p.categories).toEqual(['testcat']);expect(p.accounts).toEqual(['empty']);expect(p.protectedGroups).toBe(3);expect(p.blockedManual).toBe(0);
 const partial=cleanupPlan({...state,settlements:[]},userId,{eventIds:['linked'],accountIds:['connected']});expect(partial.manual).toEqual([]);expect(partial.blockedManual).toBe(1);expect(partial.categories).not.toContain('testcat');
});
