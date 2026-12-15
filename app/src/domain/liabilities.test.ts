import {describe,it,expect} from 'vitest';
import {firstCardDue,liabilityDues,liabilityPosition,commitmentPosition,appendAllocation,validateLiabilities,type Card,type Purchase,type Debt} from './liabilities';
import type {FinancialDataset} from './models';
const id=()=>crypto.randomUUID();
const card:Card={id:id(),kind:'card',name:'Cartão sintético',limitCents:'100000',closingDay:25,dueDay:5};
const purchase=(amountCents='10001'):Purchase=>({id:id(),kind:'purchase',cardId:card.id,name:'Compra sintética',amountCents,date:'2026-12-24',firstDue:'2027-01-05',installments:3});
const debt:Debt={id:id(),kind:'debt',name:'Credor sintético',originalCents:'10000',balanceCents:'8000',chargesCents:'1000',firstDue:'2026-12-31',installments:3};
describe('obrigações separadas do caixa',()=>{
 it('calcula ciclo de cartão antes e no fechamento',()=>{expect(firstCardDue(card,'2026-12-24')).toBe('2027-01-05');expect(firstCardDue(card,'2026-12-25')).toBe('2027-02-05');});
 it('agrega faturas e preserva centavos de parcelas',()=>{const d=liabilityDues([card,purchase(),purchase('2')].map(r=>r.kind==='purchase'&&r.amountCents==='2'?{...r,installments:1}:r));expect(d.map(x=>x.amountCents)).toEqual([3336n,3334n,3333n]);expect(d.reduce((s,x)=>s+x.amountCents,0n)).toBe(10003n);});
 it('preserva dia de vencimento do cartão após fevereiro e respeita a primeira data informada',()=>{
 const monthCard:Card={...card,dueDay:31,closingDay:20};
 const p:Purchase={...purchase(),date:'2027-02-01',firstDue:'2027-02-28'};
 expect(liabilityDues([monthCard,p]).map(d=>d.date)).toEqual(['2027-02-28','2027-03-31','2027-04-30']);
 });
 it('considera encargos conhecidos e limita último dia do mês',()=>{const d=liabilityDues([debt]);expect(d.map(x=>x.date)).toEqual(['2026-12-31','2027-01-31','2027-02-28']);expect(d.reduce((s,x)=>s+x.amountCents,0n)).toBe(9000n);});
 it('vincula pagamento parcial sem criar lançamento, impede uso duplicado, detecta estorno',()=>{
 const userId=id(),eventId=id(),accountId=id();
 const data:FinancialDataset={accounts:[],categories:[],events:[{id:eventId,userId,accountId,kind:'expense',source:'manual',status:'confirmed',certainty:'confirmed',amountCents:2000n,description:'Pagamento',competenceDate:'2026-12-03'}],settlements:[{id:id(),userId,eventId,amountCents:2000n,paymentDate:'2026-12-03',settlementDate:'2026-12-03'}],postings:[]};
 const target=liabilityDues([debt])[0]!.id;
 const records=appendAllocation([debt],data,'2026-12-03',{id:id(),kind:'allocation',target,eventId,amountCents:'1500'});
 expect(liabilityPosition(records,data,'2026-12-03').totalCents).toBe(7500n);
 expect(()=>appendAllocation(records,data,'2026-12-03',{id:id(),kind:'allocation',target:liabilityDues([debt])[1]!.id,eventId,amountCents:'600'})).toThrow();
 data.events.push({...data.events[0]!,id:id(),reversesEventId:eventId});
 expect(liabilityPosition(records,data,'2026-12-03').totalCents).toBe(9000n);expect(data.events.length).toBe(2);
 });
 it('recusa cartão inexistente e histórico duplicado',()=>{expect(()=>validateLiabilities([purchase()])).toThrow();expect(()=>validateLiabilities([card,card])).toThrow();});
});

it('suggests only unambiguous settled invoice payments and never writes an allocation',async()=>{
 const {suggestInvoicePayments}=await import('./liabilities');
 const userId=id(),accountId=id(),eventId=id();
 const c:Card={...card,name:'Nubank'};
 const records=[c,{...purchase('10000'),installments:1}];
 const data:FinancialDataset={accounts:[],categories:[],events:[{id:eventId,userId,accountId,kind:'expense',source:'import',status:'confirmed',certainty:'confirmed',amountCents:10000n,description:'Pagamento fatura Nubank',competenceDate:'2027-01-05'}],settlements:[{id:id(),userId,eventId,amountCents:10000n,paymentDate:'2027-01-05',settlementDate:'2027-01-05'}],postings:[]};
 const suggestions=suggestInvoicePayments(records,data,'2027-01-05',userId);
 expect(suggestions).toHaveLength(1);
 expect(liabilityPosition(records,data,'2027-01-05').totalCents).toBe(10000n);
 const paid=appendAllocation(records,data,'2027-01-05',{id:id(),kind:'allocation',target:suggestions[0]!.target,eventId,amountCents:'10000'});
 expect(liabilityPosition(paid,data,'2027-01-05').totalCents).toBe(0n);
 expect(suggestInvoicePayments(paid,data,'2027-01-05',userId)).toEqual([]);
 expect(data.events).toHaveLength(1);
 data.events[0]!.description='PIX supermercado';
 expect(suggestInvoicePayments(records,data,'2027-01-05',userId)).toEqual([]);
});

it('consolida o registro manual uma vez e não soma um compromisso de caixa potencialmente duplicado',()=>{
 const userId=id(),accountId=id();
 const data:FinancialDataset={accounts:[],categories:[],events:[{id:id(),userId,accountId,kind:'expense',source:'manual',status:'planned',certainty:'confirmed',amountCents:3000n,description:'Fatura possivelmente duplicada',competenceDate:'2027-01-05',dueDate:'2027-01-05'}],settlements:[],postings:[]};
 const p=commitmentPosition([card,purchase(),debt],data,'2026-12-15','2027-01',1);
 expect(p.manual.selectedCents).toBe(6334n);
 expect(p.cards.selectedCents).toBe(3334n);
 expect(p.debts.selectedCents).toBe(3000n);
 expect(p.cashCents).toBe(3000n);
 expect(p.combinedCents).toBeNull();
 expect(commitmentPosition([debt],{...data,events:[]},'2026-12-15','2027-01').combinedCents).toBe(3000n);
});
