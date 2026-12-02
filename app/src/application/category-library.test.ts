import {describe,it,expect} from 'vitest';
import {categoryLibrary,resolveLibrarySelection,findLibraryMatch} from './category-library';
import type {LocalFinancialState} from '../domain';
const state:LocalFinancialState={accounts:[],events:[],settlements:[],postings:[],outbox:[],categories:[{id:'parent',userId:'owner',name:'  ALIMENTAÇÃO ',kind:'expense'}]};
describe('biblioteca de categorias',()=>{
 it('inclui o pai antes do filho sem duplicar seleções',()=>{const child=categoryLibrary.find(t=>t.name==='Mercado')!;expect(resolveLibrarySelection([child.key,child.key]).map(t=>t.name)).toEqual(['Alimentação','Mercado']);});
 it('reaproveita categoria equivalente e distingue hierarquia',()=>{const t=categoryLibrary.find(t=>t.name==='Alimentação')!;expect(findLibraryMatch(state,t)?.id).toBe('parent');expect(findLibraryMatch(state,t,'other')).toBeUndefined();});
 it('rejeita seleção desconhecida',()=>expect(()=>resolveLibrarySelection(['invalid'])).toThrow());
});
