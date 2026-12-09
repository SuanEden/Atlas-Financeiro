import {describe,it,expect} from 'vitest';
import {removeArchivedAccounts,isRemovedAccount,readRemovedAccounts,writeRemovedAccounts} from '../src/application/removed-accounts';
import type {FinancialDataset,EntityLifecycleRecord} from '../src/domain';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',other='cccccccc-cccc-4ccc-8ccc-cccccccccccc',operationId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const metadata={name:'Conta arquivada',kind:'checking' as const,availability:'free' as const};
const row:EntityLifecycleRecord={operationId,userId:owner,entity:'account',entityId:id,expectedVersion:0,version:1,nextState:'archived',revision:1,metadata};
const state:FinancialDataset={accounts:[{id,userId:owner,...metadata},{id:other,userId:owner,...metadata}],categories:[],events:[],settlements:[],postings:[],entityLifecycles:[row]};
describe('exclusão da lista',()=>{
 it('remove só arquivadas e preserva os registros financeiros',()=>{
 const rows=removeArchivedAccounts(state,owner,[id],[]);expect(isRemovedAccount(state,owner,id,rows)).toBe(true);expect(isRemovedAccount(state,owner,other,rows)).toBe(false);expect(state.accounts).toHaveLength(2);
 expect(()=>removeArchivedAccounts(state,owner,[id,other],[])).toThrow();expect(()=>removeArchivedAccounts(state,other,[id],[])).toThrow();
 });
 it('não oculta conta reativada nem uma nova versão de arquivamento',()=>{
 const rows=removeArchivedAccounts(state,owner,[id],[]);
 expect(isRemovedAccount({...state,entityLifecycles:[row,{...row,nextState:'active',version:2,expectedVersion:1}]},owner,id,rows)).toBe(false);
 expect(isRemovedAccount({...state,entityLifecycles:[row,{...row,nextState:'archived',version:3,expectedVersion:2}]},owner,id,rows)).toBe(false);
 });
 it('persiste preferência separada por perfil e permite restaurar',()=>{
 const data=new Map<string,string>(),storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value);}};
 const rows=removeArchivedAccounts(state,owner,[id],[]);writeRemovedAccounts(storage,'a',rows);expect(readRemovedAccounts(storage,'a')).toEqual(rows);expect(readRemovedAccounts(storage,'b')).toEqual([]);writeRemovedAccounts(storage,'a',[]);expect(readRemovedAccounts(storage,'a')).toEqual([]);
 });
});
