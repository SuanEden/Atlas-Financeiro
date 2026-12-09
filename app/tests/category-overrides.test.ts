import {describe,it,expect} from 'vitest';
import {projectCategories,updateOverrides,exportCategoryOverrides,restoreCategoryOverrides} from '../src/application/category-overrides';
import type {LocalFinancialState} from '../src/domain';
const user='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',event='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',account='cccccccc-cccc-4ccc-8ccc-cccccccccccc',cat='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const state:LocalFinancialState={accounts:[{id:account,userId:user,name:'Conta',kind:'checking',availability:'free'}],categories:[{id:cat,userId:user,name:'Dízimo',kind:'expense'}],events:[{id:event,userId:user,kind:'expense',source:'import',status:'confirmed',certainty:'confirmed',amountCents:1250n,accountId:account,description:'PIX identificado',competenceDate:'2026-12-08'}],settlements:[],postings:[],outbox:[]};
describe('classificação sem estorno',()=>{it('projeta categoria sem mudar evento original, valores ou outbox',()=>{const rows=updateOverrides([],state,user,[event],cat);const result=projectCategories(state,user,rows);expect(result.events[0]?.categoryId).toBe(cat);expect(state.events[0]?.categoryId).toBeUndefined();expect(result.events[0]?.amountCents).toBe(1250n);expect(result.postings).toBe(state.postings);expect(result.outbox).toBe(state.outbox);expect(projectCategories(state,user,updateOverrides(rows,state,user,[event],null)).events[0]?.categoryId).toBeUndefined();});it('recusa proprietário diferente e eventos inexistentes',()=>{expect(()=>updateOverrides([],state,'other',[event],cat)).toThrow();expect(()=>updateOverrides([],state,user,[account],cat)).toThrow();});});

it('exporta e recupera sem sobrescrever conflitos nem aceitar outro perfil',()=>{
 const rows=updateOverrides([],state,user,[event],cat),json=exportCategoryOverrides(rows,'scope');
 expect(restoreCategoryOverrides(json,'scope',[],state,user)).toEqual(rows);
 expect(()=>restoreCategoryOverrides(json,'other',[],state,user)).toThrow();
 expect(()=>restoreCategoryOverrides(json,'scope',[{eventId:event,categoryId:null}],state,user)).toThrow();
});
