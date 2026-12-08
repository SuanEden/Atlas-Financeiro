import {expect,it} from 'vitest';
import {isReimbursementCategory} from './reimbursements';
import type {Category} from './models';
const rows:Category[]=[{id:'r',userId:'u',name:' REEMBOLSOS ',kind:'income'},{id:'s',userId:'u',name:'Compartilhadas',kind:'income',parentId:'r'},{id:'e',userId:'u',name:'Despesa',kind:'expense',parentId:'r'},{id:'c',userId:'u',name:'Ciclo',kind:'income',parentId:'c'},{id:'o',userId:'v',name:'Reembolsos',kind:'income'}];
it('reconhece somente hierarquia explícita do proprietário e rejeita ciclo, despesa e categoria ausente',()=>{
 expect(isReimbursementCategory(rows,'r','u')).toBe(true);expect(isReimbursementCategory(rows,'s','u')).toBe(true);
 for(const id of ['e','c','o','missing',undefined])expect(isReimbursementCategory(rows,id,'u')).toBe(false);
});
