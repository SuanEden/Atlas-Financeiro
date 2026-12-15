import {describe,it,expect} from 'vitest';
import {summarizeReportedCardBalances,connectedCards} from './connected-cards';
const item='a3000000-0000-4000-8000-000000000001',id='a3000000-0000-4000-8000-000000000002';
const credit={id,itemId:item,type:'CREDIT',subtype:'CREDIT_CARD',currencyCode:'BRL',name:'Cartão teste',number:'xxxx1234',balance:250.19,creditData:{creditLimit:1000,availableCreditLimit:749.81,balanceCloseDate:null,balanceDueDate:'2027-01-10',brand:'VISA'}};
describe('cartões bancários somente leitura',()=>{
 it('identifica crédito e mantém centavos, ignora conta corrente',()=>{const result=connectedCards({results:[{type:'BANK',id:'other'},credit]},'Banco teste',item);expect(result.partial).toBe(false);expect(result.cards).toHaveLength(1);expect(result.cards[0]).toMatchObject({limitCents:100000n,availableCents:74981n,balanceCents:25019n,closingDate:null,dueDate:'2027-01-10',lastFour:'1234'});});
 it('não inventa dados e não expõe número completo',()=>{const c=connectedCards({results:[{...credit,number:'1234567812345678',creditData:{},balance:null}]},'Banco teste',item).cards[0]!;expect(c.limitCents).toBeNull();expect(c.dueDate).toBeNull();expect(c.balanceCents).toBeNull();expect(c.lastFour).toBeNull();});
 it('bloqueia outra conexão e moeda, sinaliza resposta parcial e evita duplicação',()=>{const r=connectedCards({totalPages:2,results:[credit,credit,{...credit,itemId:'foreign'},{...credit,currencyCode:'USD'}]},'Banco teste',item);expect(r.cards).toHaveLength(1);expect(r.partial).toBe(true);expect(()=>connectedCards({},'Banco teste',item)).toThrow();});
});

it('separa saldos informativos positivos, créditos e valores ausentes, sem inferir dívida',()=>{
 const card={id:'synthetic',bank:'Banco',name:'Cartão',brand:null,lastFour:null,limitCents:null,availableCents:null,balanceCents:1000n,closingDate:null,dueDate:null,updatedAt:null,status:null};
 expect(summarizeReportedCardBalances([card,{...card,id:'credit',balanceCents:-200n},{...card,id:'unknown',balanceCents:null}])).toEqual({positiveCents:1000n,creditCents:200n,unknownCount:1,complete:false});
});
