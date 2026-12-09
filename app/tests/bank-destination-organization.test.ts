import {describe,it,expect} from 'vitest';
import {eligibleBankAccounts} from '../src/application/bank-destination';
import {enrichGenericBankNames} from '../src/remote/bank-connections';
import {removeArchivedAccounts,isRemovedAccount} from '../src/application/removed-accounts';
import type {FinancialDataset} from '../src/domain';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',active='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',archived='cccccccc-cccc-4ccc-8ccc-cccccccccccc',cat='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const meta={name:'Conta',kind:'checking' as const,availability:'free' as const};
const category={name:'Categoria',kind:'expense' as const};
const data:FinancialDataset={accounts:[{id:active,userId:owner,...meta},{id:archived,userId:owner,...meta}],categories:[{id:cat,userId:owner,...category}],events:[],settlements:[],postings:[],entityLifecycles:[{operationId:'1',userId:owner,entity:'account',entityId:archived,expectedVersion:0,version:1,nextState:'archived',revision:1,metadata:meta},{operationId:'2',userId:owner,entity:'category',entityId:cat,expectedVersion:0,version:1,nextState:'archived',revision:2,metadata:category}]};
describe('destinos e organização',()=>{
it('não permite contas arquivadas no destino mesmo antes da exclusão da lista',()=>{expect(eligibleBankAccounts(data,owner).map(a=>a.id)).toEqual([active]);expect(eligibleBankAccounts(data,'outro')).toEqual([]);});
it('exclui categoria arquivada sem modificar conta ou histórico',()=>{const rows=removeArchivedAccounts(data,owner,[cat],[],'category');expect(isRemovedAccount(data,owner,cat,rows,'category')).toBe(true);expect(isRemovedAccount(data,owner,archived,rows)).toBe(false);expect(data.categories).toHaveLength(1);});
it('nomeia conexão genérica por conta retornada e não reaproveita logo do agregador',async()=>{const bank={id:active,name:'MeuPluggy',imageUrl:'https://cdn.pluggy.ai/assets/connector-icons/1.svg'};expect(await enrichGenericBankNames([bank],async()=>({results:[{itemId:active,type:'BANK',currencyCode:'BRL',name:'InfinitePay'}]}))).toEqual([{id:active,name:'InfinitePay',accountLabel:true}]);expect(await enrichGenericBankNames([bank],async()=>({results:[{itemId:archived,type:'BANK',currencyCode:'BRL',name:'Outro'}]}))).toEqual([bank]);});
});
