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
