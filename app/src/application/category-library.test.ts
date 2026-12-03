import {describe,it,expect} from 'vitest';
import {categoryLibrary,resolveLibrarySelection,findLibraryMatch,toggleLibrarySelection} from './category-library';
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
 it('rejeita seleção desconhecida',()=>expect(()=>resolveLibrarySelection(['invalid'])).toThrow());
});
