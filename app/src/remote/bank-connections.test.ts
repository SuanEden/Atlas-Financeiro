import {describe,expect,it} from 'vitest';
import {validateBankConnections,checkBankConnection} from './bank-connections';
const id='a3000000-0000-4000-8000-000000000001';
describe('conexões privadas',()=>{
 it('aceita somente registros válidos',()=>{expect(validateBankConnections({results:[{id,name:' Banco '}]})).toEqual([{id,name:'Banco'}]);});
 it('rejeita lista inválida e duplicidade',()=>{for(const raw of [null,{results:[{id:'x',name:'Banco'}]},{results:[{id,name:''}]},{results:[{id,name:'Banco'},{id,name:'Outro'}]}])expect(()=>validateBankConnections(raw)).toThrow();});
});

it('confere conexão somente por leitura, sem revelar identificadores, saldos ou detalhes de erro',async()=>{
 const bank={id,name:'Banco sintético'},calls:string[]=[];
 const probe=await checkBankConnection(bank,async resource=>{calls.push(resource);return resource==='item'?{status:'UPDATED'}:{results:[{id:'private-account',balance:123.45}]};},()=>true);
 expect(calls).toEqual(['item','accounts']);expect(probe).toEqual({name:'Banco sintético',state:'consulted',accounts:1});
 expect(JSON.stringify(probe)).not.toContain('private-account');expect(JSON.stringify(probe)).not.toContain('123.45');
 const auth=await checkBankConnection(bank,async resource=>{expect(resource).toBe('item');return {status:'LOGIN_ERROR'};},()=>true);
 expect(auth?.state).toBe('authorization_required');
 expect((await checkBankConnection(bank,async()=>{throw Error('private-provider');},()=>true))).toEqual({name:'Banco sintético',state:'unavailable',accounts:null});
 let current=true;
 expect(await checkBankConnection(bank,async resource=>{expect(resource).toBe('item');current=false;return {status:'UPDATED'};},()=>current)).toBeNull();
});
