import {describe,it,expect} from 'vitest';
import {containsPhrase,keywordCategoryIds,keywordCandidates,upsertKeywordRule,validKeyword,type KeywordRule} from '../src/application/keyword-rules';
import {invoiceOptions,confirmInvoiceAllocation} from '../src/domain/invoice-allocation';
import {liabilityPosition,type Card,type Purchase} from '../src/domain/liabilities';
import type {LocalFinancialState,FinancialEvent} from '../src/domain';
const id=()=>crypto.randomUUID();
const owner=id(),account=id(),other=id(),category=id(),food=id();
const expense=(description:string,accountId=account):FinancialEvent=>({id:id(),userId:owner,accountId,kind:'expense',source:'import',status:'confirmed',certainty:'confirmed',amountCents:38696n,description,competenceDate:'2026-12-08'});
const makeState=(events:FinancialEvent[]):LocalFinancialState=>({accounts:[{id:account,userId:owner,name:'Nubank',kind:'checking',availability:'free'},{id:other,userId:owner,name:'Outra conta',kind:'checking',availability:'free'}],categories:[{id:category,userId:owner,name:'Uber',kind:'expense'},{id:food,userId:owner,name:'Alimentação',kind:'expense'}],events,settlements:events.map(e=>({id:id(),userId:owner,eventId:e.id,amountCents:e.amountCents,paymentDate:e.competenceDate,settlementDate:e.competenceDate})),postings:[],outbox:[]});
const rule=(phrase:string,categoryId=category):KeywordRule=>({id:id(),phrase,accountId:account,categoryId,kind:'expense'});
describe('Inteligência NEXO',()=>{
 it('usa palavras inteiras, normaliza acentos, não aprende termos genéricos',()=>{
  expect(containsPhrase('Compra | UBER TRIP','uber')).toBe(true);expect(containsPhrase('superuber','uber')).toBe(false);expect(containsPhrase('PIX Igreja São João','sao joao')).toBe(true);expect(validKeyword('PIX')).toBe(false);expect(validKeyword('Pagamento de fatura')).toBe(false);
 });
 it('separa conta, conflitos, categoria existente e pagamento de fatura',()=>{
  const trip=expense('Uber Trip'),eats=expense('Uber Eats'),outside=expense('Uber',other),paid=expense('Pagamento de fatura Uber'),classified={...expense('Uber'),categoryId:category};
  const state=makeState([trip,eats,outside,paid,classified]);
  const rules=upsertKeywordRule(upsertKeywordRule([],rule('Uber')),rule('Uber Eats',food));
  const result=keywordCandidates(state,owner,rules);
  expect(result.matches.map(m=>[m.event.id,m.categoryIds])).toEqual([[trip.id,[category]],[eats.id,[category,food]]]);
  expect(result.review.map(e=>e.id)).toEqual([outside.id]);expect(state.events[0]?.categoryId).toBeUndefined();
 });
 it('preserva a regra existente quando outra categoria é proposta para a mesma expressão', () => {
  const original = rule('uber');
  const rows = [original];
  expect(upsertKeywordRule(rows, rule(' Uber '))).toEqual(rows);
  expect(() => upsertKeywordRule(rows, rule('UBER', food))).toThrow('Já existe um padrão');
  expect(rows).toEqual([original]);
  expect(upsertKeywordRule(rows, {...original, categoryId: food})).toEqual([{...original, categoryId: food}]);
 });
 it('confirma pagamento parcial de fatura manual e não permite duplicação',()=>{
  const payment=expense('Pagamento de fatura'),state=makeState([payment]);
  const card:Card={id:id(),kind:'card',name:'Nubank',limitCents:'300000',closingDay:25,dueDay:10};
  const purchase:Purchase={id:id(),kind:'purchase',cardId:card.id,name:'Compra',amountCents:'120000',date:'2026-11-20',firstDue:'2026-12-10',installments:1};
  const records=[card,purchase],options=invoiceOptions(records,state,owner,payment.id,'2026-12-09');
  expect(options.available).toBe(38696n);expect(options.options).toHaveLength(1);
  const target=options.options[0]!.id;
  const linked=confirmInvoiceAllocation(records,state,owner,payment.id,target,38696n,'2026-12-09',id());
  expect(liabilityPosition(linked,state,'2026-12-09').totalCents).toBe(81304n);expect(state.events).toHaveLength(1);
  expect(()=>confirmInvoiceAllocation(linked,state,owner,payment.id,target,1n,'2026-12-09',id())).toThrow();
  expect(()=>confirmInvoiceAllocation(records,state,owner,payment.id,target,38697n,'2026-12-09',id())).toThrow();
  expect(invoiceOptions(records,state,other,payment.id,'2026-12-09').options).toEqual([]);
 });
});

it('sugere no lançamento novo, sem classificar estorno ou fatura',()=>{const state=makeState([]),rules=[rule('uber'),rule('uber eats',food)];expect(keywordCategoryIds(rules,'Uber Eats','expense',account,state.categories)).toEqual([category,food]);expect(keywordCategoryIds(rules,'Pagamento de fatura Uber','expense',account,state.categories)).toEqual([]);expect(keywordCategoryIds(rules,'Estorno Uber','expense',account,state.categories)).toEqual([]);});

it('preserva a regra desativada sem sugerir categorias em lançamentos novos ou existentes', () => {
 const state = makeState([expense('Uber Trip')]);
 const disabled = {...rule('uber'), disabled: true as const};
 expect(upsertKeywordRule([], disabled)).toEqual([disabled]);
 expect(keywordCandidates(state, owner, [disabled]).matches).toEqual([]);
 expect(keywordCategoryIds([disabled], 'Uber Trip', 'expense', account, state.categories)).toEqual([]);
});
