import {describe,it,expect} from 'vitest';
import {categoryLibrary,resolveLibrarySelection,findLibraryMatch,toggleLibrarySelection,previewCategoryLibrary} from './category-library';
import type {LocalFinancialState} from '../domain';
const state:LocalFinancialState={accounts:[],events:[],settlements:[],postings:[],outbox:[],categories:[{id:'parent',userId:'owner',name:'  ALIMENTAÇÃO ',kind:'expense'}]};
describe('biblioteca de categorias',()=>{
 it('inclui o pai antes do filho sem duplicar seleções',()=>{const child=categoryLibrary.find(t=>t.name==='Mercado')!;expect(resolveLibrarySelection([child.key,child.key]).map(t=>t.name)).toEqual(['Alimentação','Mercado']);});
 it('reaproveita categoria equivalente e distingue hierarquia',()=>{const t=categoryLibrary.find(t=>t.name==='Alimentação')!;expect(findLibraryMatch(state,t)?.id).toBe('parent');expect(findLibraryMatch(state,t,'other')).toBeUndefined();});
 it('marca a categoria superior ao selecionar uma subcategoria e remove descendentes ao desmarcar o grupo',()=>{
  const parent=categoryLibrary.find(t=>t.name==='Alimentação')!,child=categoryLibrary.find(t=>t.name==='Mercado')!;
  const selected=toggleLibrarySelection([],child.key);
  expect(selected).toEqual([parent.key,child.key]);
  expect(toggleLibrarySelection(selected,parent.key)).toEqual([]);
 });
 it('reconhece equivalência sem acento, preserva chaves antigas e inclui novos modelos',()=>{
  const t=categoryLibrary.find(t=>t.key==='group-0')!;
  expect(t.name).toBe('Alimentação');
  expect(categoryLibrary.find(t=>t.key==='group-0-0')?.name).toBe('Mercado');
  expect(findLibraryMatch({...state,categories:[{...state.categories[0]!,name:'ALIMENTACAO'}]},t)?.id).toBe('parent');
  expect(categoryLibrary.some(t=>t.name==='Spotify')).toBe(true);
  expect(categoryLibrary.some(t=>t.name==='Pagamento de fatura')).toBe(false);
 });
 it('rejeita seleção desconhecida',()=>expect(()=>resolveLibrarySelection(['invalid'])).toThrow());
});

it('prévia distingue reutilização, subcategoria ausente e pai ainda não criado',()=>{
 const child=categoryLibrary.find(t=>t.name==='Mercado')!;
 expect(previewCategoryLibrary(state,[child.key]).map(r=>[r.name,r.existingId])).toEqual([['Alimentação','parent'],['Mercado',null]]);
 const complete={...state,categories:[...state.categories,{id:'child',userId:'owner',name:'Mercado',kind:'expense' as const,parentId:'parent'}]};
 expect(previewCategoryLibrary(complete,[child.key]).map(r=>r.existingId)).toEqual(['parent','child']);
 expect(previewCategoryLibrary({...complete,categories:[]},[child.key]).every(r=>r.existingId===null)).toBe(true);
 expect(()=>previewCategoryLibrary({...state,categories:[...state.categories,{...state.categories[0]!,id:'duplicate'}]},[child.key])).toThrow(/duplicidade/);
});
