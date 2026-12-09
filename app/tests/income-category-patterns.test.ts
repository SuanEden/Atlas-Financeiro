import {it,expect} from 'vitest';
import {savePattern,readPatterns,findPattern,canRememberPattern,removePattern} from '../src/application/category-patterns';
const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',id='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
it('memoriza receita genérica somente com conta e direção explícitas, sem inferir salário em outra conta',()=>{
 const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};
 const context={kind:'income' as const,accountId:a},cat={id,userId:a,name:'Salário',kind:'income' as const};
 expect(canRememberPattern('Transferência Recebida')).toBe(false);
 expect(canRememberPattern('Transferência Recebida',context)).toBe(true);
 savePattern(storage,'owner','Transferência Recebida',id,context);
 const rules=readPatterns(storage,'owner');
 expect(findPattern(rules,'transferencia recebida',[cat],context)).toEqual(cat);
 expect(findPattern(rules,'transferencia recebida',[cat],{...context,accountId:b})).toBeUndefined();
 expect(findPattern(rules,'transferencia recebida',[cat],{kind:'expense',accountId:a})).toBeUndefined();
 expect(canRememberPattern('Pagamento de fatura',context)).toBe(false);
 removePattern(storage,'owner','transferencia recebida',context);expect(readPatterns(storage,'owner')).toEqual([]);
});
