import {expect,it} from 'vitest';
import {netWorthBase,netWorthValue} from './net-worth';
import type {FinancialDataset} from '../domain';
it('não inventa saldo ou soma posições de ativos de novo, e aceita passivos externos',()=>{
 const data:FinancialDataset={accounts:[{id:'a',userId:'u',kind:'investment',name:'Investimentos',availability:'reserved'}],categories:[],events:[],settlements:[],postings:[]};
 expect(netWorthBase(data,'2026-12-07').balanceCents).toBeNull();
 expect(netWorthValue({date:'2026-12-07',accountBalanceCents:'10000',externalAssetsCents:'2000',externalLiabilitiesCents:'3000',accountCount:1})).toBe(9000n);
});
