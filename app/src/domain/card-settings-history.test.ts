import {describe,it,expect} from 'vitest';
import {validateLiabilities,liabilityDues,type Card,type Purchase,type CardSettingsRecord} from './liabilities';

const card:Card={id:'a3000000-0000-4000-8000-000000000001',kind:'card',name:'Cartão',limitCents:'100000',closingDay:20,dueDay:5};
const purchase:Purchase={id:'a3000000-0000-4000-8000-000000000002',kind:'purchase',cardId:card.id,name:'Compra antiga',amountCents:'30000',date:'2026-12-01',firstDue:'2027-01-10',installments:3};
const settings:CardSettingsRecord={id:'a3000000-0000-4000-8000-000000000003',kind:'card_settings',cardId:card.id,name:'Cartão atualizado',limitCents:'150000',closingDay:18,dueDay:10,archived:false};

describe('vencimento e configurações versionadas de cartões',()=>{
 it('preserva o vencimento legado das compras existentes após ajuste do cartão',()=>{
  expect(liabilityDues(validateLiabilities([card,purchase,settings])).map(x=>x.date)).toEqual(['2027-01-10','2027-02-05','2027-03-05']);
 });
 it('usa o dia configurado em novas compras parceladas',()=>{
  const next:Purchase={...purchase,id:'a3000000-0000-4000-8000-000000000004',name:'Compra nova',dueDay:10};
  expect(liabilityDues(validateLiabilities([card,settings,next])).map(x=>x.date)).toEqual(['2027-01-10','2027-02-10','2027-03-10']);
 });
 it('rejeita configuração antes do cartão, dia inválido ou arquivamento não booleano',()=>{
  expect(()=>validateLiabilities([settings,card])).toThrow();
  expect(()=>validateLiabilities([card,{...settings,dueDay:32}])).toThrow();
  expect(()=>validateLiabilities([card,{...settings,archived:'true'}])).toThrow();
 });
});
