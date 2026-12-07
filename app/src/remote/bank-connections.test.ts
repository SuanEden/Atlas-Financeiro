import {describe,expect,it} from 'vitest';
import {validateBankConnections} from './bank-connections';
const id='a3000000-0000-4000-8000-000000000001';
describe('conexões privadas',()=>{
 it('aceita somente registros válidos',()=>{expect(validateBankConnections({results:[{id,name:' Banco '}]})).toEqual([{id,name:'Banco'}]);});
 it('rejeita lista inválida e duplicidade',()=>{for(const raw of [null,{results:[{id:'x',name:'Banco'}]},{results:[{id,name:''}]},{results:[{id,name:'Banco'},{id,name:'Outro'}]}])expect(()=>validateBankConnections(raw)).toThrow();});
});
