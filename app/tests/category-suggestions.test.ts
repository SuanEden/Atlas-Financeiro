import {expect,it} from 'vitest';
import {suggestExpenseCategory} from '../src/ui/category-suggestions';
import type {Category} from '../src/domain';
const row=(id:string,name:string,parentId?:string):Category=>({id,userId:'owner',name,kind:'expense',...(parentId?{parentId}:{})});
it('only suggests an existing unique category under the correct parent',()=>{
 const rows=[row('parent','Comunicação e tecnologia'),row('child','Spotify','parent')];
 expect(suggestExpenseCategory('Spotify Premium',rows)?.categoryId).toBe('child');
 expect(suggestExpenseCategory('Pix Spotify',rows)).toBeUndefined();
 expect(suggestExpenseCategory('Spotify pagamento',rows)).toBeUndefined();
 expect(suggestExpenseCategory('Spotify',rows.slice(1))).toBeUndefined();
 expect(suggestExpenseCategory('Spotify',[...rows,row('duplicate','Spotify','parent')])).toBeUndefined();
});


it('learns an exact description from confirmed expenses but refuses conflicts and ambiguous transfers',()=>{
 const rows=[row('parent','Alimentação'),row('child','Mercado','parent'),row('other','Padaria','parent')];
 const history=[{description:'Loja Exemplo',kind:'expense' as const,status:'confirmed' as const,certainty:'confirmed' as const,categoryId:'child'}];
 expect(suggestExpenseCategory(' loja  EXEMPLO ',rows,history)?.categoryId).toBe('child');
 expect(suggestExpenseCategory('Loja Exemplo 2',rows,history)).toBeUndefined();
 expect(suggestExpenseCategory('Loja Exemplo',rows,[...history,{...history[0]!,categoryId:'other'}])).toBeUndefined();
 expect(suggestExpenseCategory('Loja Exemplo',rows.slice(0,1),history)).toBeUndefined();
 expect(suggestExpenseCategory('Pix Loja Exemplo',rows,[{...history[0]!,description:'Pix Loja Exemplo'}])).toBeUndefined();
 expect(suggestExpenseCategory('Loja Exemplo',rows,[{...history[0]!,status:'planned'}])).toBeUndefined();
});

it('reconhece nomes existentes sem criar categorias e não escolhe entre duas raízes compatíveis',()=>{
 const rows=[row('t','Transporte'),row('u','Uber','t'),row('s','Serviços e assinaturas'),row('c','ChatGPT','s')];
 expect(suggestExpenseCategory('Uber *Trip',rows)?.categoryId).toBe('u');
 expect(suggestExpenseCategory('ChatGPT Plus',rows)?.categoryId).toBe('c');
 expect(suggestExpenseCategory('Pix ChatGPT',rows)).toBeUndefined();
 expect(suggestExpenseCategory('ChatGPT',[...rows,row('old','Comunicação e tecnologia'),row('oldchat','ChatGPT','old')])).toBeUndefined();
});
