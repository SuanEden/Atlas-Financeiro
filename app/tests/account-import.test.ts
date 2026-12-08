import {describe,it,expect} from 'vitest';
import {parseAccountImport,accountImportKey,classifyAccountImport} from '../src/application/account-import';
const make=(accounts:unknown[])=>JSON.stringify({format:'nexo-bank-accounts',schemaVersion:1,accounts});
describe('importação de contas sem saldo',()=>{
 it('aceita apenas metadados de contas',()=>expect(parseAccountImport(make([{name:'Carteira',kind:'cash',availability:'free'}]))).toEqual([{name:'Carteira',kind:'cash',availability:'free'}]));
 it('recusa valores financeiros',()=>expect(()=>parseAccountImport(make([{name:'Carteira',kind:'cash',availability:'free',balanceCents:1}]))).toThrow());
 it('recusa transporte livre e duplicidades',()=>{expect(()=>parseAccountImport(make([{name:'Ônibus',kind:'transport',availability:'free'}]))).toThrow();expect(()=>parseAccountImport(make([{name:'Ônibus',kind:'transport',availability:'restricted'},{name:'onibus',kind:'transport',availability:'restricted'}]))).toThrow();expect(accountImportKey('  Ônibus ')).toBe('onibus');});
});

describe('prévia de contas arquivadas',()=>{
 const user='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 const row={name:'Nubank',kind:'digital' as const,availability:'free' as const};
 const existing={id,userId:user,...row};
 const archived={operationId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',userId:user,entity:'account' as const,entityId:id,expectedVersion:0,version:1,nextState:'archived' as const,revision:1,metadata:{name:row.name,kind:row.kind,availability:row.availability}};
 it('distingue conta nova, ativa e arquivada',()=>{
  expect(classifyAccountImport(row,[],[],user)).toEqual({status:'new'});
  expect(classifyAccountImport(row,[existing],[],user)).toEqual({status:'active'});
  expect(classifyAccountImport(row,[existing],[archived],user)).toEqual({status:'archived',account:existing});
 });
 it('não associa conta de outro proprietário',()=>expect(classifyAccountImport(row,[existing],[archived],'other')).toEqual({status:'new'}));
});
