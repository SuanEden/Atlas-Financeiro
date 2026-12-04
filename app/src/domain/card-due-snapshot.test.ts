import {describe,it,expect} from 'vitest';
import {validateLiabilities,liabilityDues,type Card,type Purchase} from './liabilities';

const card:Card={id:'a3000000-0000-4000-8000-000000000001',kind:'card',name:'Cartão',limitCents:'100000',closingDay:20,dueDay:5};
const purchase:Purchase={id:'a3000000-0000-4000-8000-000000000002',kind:'purchase',cardId:card.id,name:'Compra',amountCents:'30000',date:'2026-12-01',firstDue:'2027-01-10',installments:3};

describe('vencimento imutável por compra parcelada',()=>{
 it('preserva a regra legada quando a compra não define um dia próprio',()=>{
  expect(liabilityDues(validateLiabilities([card,purchase])).map(x=>x.date)).toEqual(['2027-01-10','2027-02-05','2027-03-05']);
 });
 it('usa o dia escolhido na compra para todas as parcelas posteriores',()=>{
  expect(liabilityDues(validateLiabilities([card,{...purchase,dueDay:10}])).map(x=>x.date)).toEqual(['2027-01-10','2027-02-10','2027-03-10']);
 });
 it('rejeita dia inválido',()=>{
  expect(()=>validateLiabilities([card,{...purchase,dueDay:32}])).toThrow();
 });
});
