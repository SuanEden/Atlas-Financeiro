import {describe,it,expect} from 'vitest';
import {parseAccountImport,accountImportKey} from '../src/application/account-import';
const make=(accounts:unknown[])=>JSON.stringify({format:'nexo-bank-accounts',schemaVersion:1,accounts});
describe('importação de contas sem saldo',()=>{
 it('aceita apenas metadados de contas',()=>expect(parseAccountImport(make([{name:'Carteira',kind:'cash',availability:'free'}]))).toEqual([{name:'Carteira',kind:'cash',availability:'free'}]));
 it('recusa valores financeiros',()=>expect(()=>parseAccountImport(make([{name:'Carteira',kind:'cash',availability:'free',balanceCents:1}]))).toThrow());
 it('recusa transporte livre e duplicidades',()=>{expect(()=>parseAccountImport(make([{name:'Ônibus',kind:'transport',availability:'free'}]))).toThrow();expect(()=>parseAccountImport(make([{name:'Ônibus',kind:'transport',availability:'restricted'},{name:'onibus',kind:'transport',availability:'restricted'}]))).toThrow();expect(accountImportKey('  Ônibus ')).toBe('onibus');});
});
