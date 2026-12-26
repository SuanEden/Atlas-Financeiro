import {expect,it} from 'vitest';
import {loadConnectedBills,parseConnectedBills,suggestConnectedBillPayment,planAutoBillPayments} from './connected-bills';
import type {FinancialDataset} from '../domain';
const bill={id:'bill',dueDate:'2026-12-05T00:00:00',totalAmount:100.25,totalAmountCurrencyCode:'BRL',minimumPaymentAmount:10,payments:[{id:'payment',paymentDate:'2026-12-01',amount:100.25,currencyCode:'BRL',valueType:'FULL_PAYMENT'}]};
it('parses exact BRL, rejects other currencies and invalid dates, loads pages',async()=>{
 expect(parseConnectedBills({totalPages:1,results:[bill]}).bills[0]?.totalCents).toBe(10025n);
 expect(parseConnectedBills({totalPages:1,results:[{...bill,totalAmountCurrencyCode:'USD'}]}).partial).toBe(true);
 expect(parseConnectedBills({totalPages:1,results:[{...bill,dueDate:'2026-02-30'}]}).bills).toEqual([]);
 expect((await loadConnectedBills(async p=>({totalPages:2,results:[{...bill,id:'bill-'+p}]}))).bills).toHaveLength(2);
});
it('suggests a matching settled cash event, not a bill settlement',()=>{
 const data:FinancialDataset={accounts:[],categories:[],events:[{id:'e',userId:'u',accountId:'a',description:'Pagamento fatura Nubank',amountCents:10025n,kind:'expense',source:'import',status:'confirmed',certainty:'confirmed',competenceDate:'2026-12-01'}],settlements:[{id:'s',userId:'u',eventId:'e',amountCents:10025n,paymentDate:'2026-12-01',settlementDate:'2026-12-01'}],postings:[]};
 const payment=parseConnectedBills({totalPages:1,results:[bill]}).bills[0]!.payments[0]!;
 expect(suggestConnectedBillPayment(payment,'Nubank',data)?.id).toBe('e');
 expect(suggestConnectedBillPayment(payment,'Infinite',data)).toBeUndefined();
 expect(data.events).toHaveLength(1);
});

it('persists explicit payment matches and prevents reuse of an event',async()=>{
 const {confirmBillPayment,readConfirmedBillPayments,removeBillPaymentLink}=await import('./connected-bills');
 const payment={id:'payment',date:'2026-12-01',amountCents:10025n,valueType:null};
 const data:FinancialDataset={accounts:[],categories:[],events:[{id:'e',userId:'u',accountId:'a',description:'Pagamento fatura Nubank',amountCents:10025n,kind:'expense',source:'import',status:'confirmed',certainty:'confirmed',competenceDate:'2026-12-01'}],settlements:[{id:'s',userId:'u',eventId:'e',amountCents:10025n,paymentDate:'2026-12-01',settlementDate:'2026-12-01'}],postings:[]};
 const map=new Map<string,string>(),storage={getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v)}} as Storage;
 expect(confirmBillPayment(storage,'test','card',payment,'Nubank',data,'e')).toHaveLength(1);
 expect(readConfirmedBillPayments(storage,'test')).toHaveLength(1);
 expect(readConfirmedBillPayments(storage,'other')).toHaveLength(0);
 expect(()=>confirmBillPayment(storage,'test','card',{...payment,id:'other'},'Nubank',data,'e')).toThrow();
 expect(removeBillPaymentLink(storage,'test','card','payment')).toEqual([]);
 expect(data.events).toHaveLength(1);
});

it('reconhece descrição genérica somente quando a conta pertence ao mesmo banco e valor/data conferem',()=>{
 const data:FinancialDataset={accounts:[{id:'a',userId:'u',name:'Nubank',kind:'checking',availability:'free'}],categories:[],events:[{id:'e',userId:'u',accountId:'a',description:'Pagamento de fatura',amountCents:10025n,kind:'expense',source:'import',status:'confirmed',certainty:'confirmed',competenceDate:'2026-12-01'}],settlements:[{id:'s',userId:'u',eventId:'e',amountCents:10025n,paymentDate:'2026-12-01',settlementDate:'2026-12-01'}],postings:[]};
 const payment=parseConnectedBills({totalPages:1,results:[bill]}).bills[0]!.payments[0]!;
 expect(suggestConnectedBillPayment(payment,'Nubank',data)?.id).toBe('e');expect(suggestConnectedBillPayment(payment,'Outro',data)).toBeUndefined();expect(suggestConnectedBillPayment({...payment,date:'2026-12-02'},'Nubank',data)).toBeUndefined();
});
it('vincula sozinho só quando a correspondência é única e não foi desfeita',()=>{
 const data:FinancialDataset={accounts:[{id:'a',userId:'u',name:'Nubank',kind:'checking',availability:'free'}],categories:[],events:[{id:'e',userId:'u',accountId:'a',description:'Pagamento de fatura',amountCents:10025n,kind:'expense',source:'import',status:'confirmed',certainty:'confirmed',competenceDate:'2026-12-01'}],settlements:[{id:'s',userId:'u',eventId:'e',amountCents:10025n,paymentDate:'2026-12-01',settlementDate:'2026-12-01'}],postings:[]};
 const payment=parseConnectedBills({totalPages:1,results:[bill]}).bills[0]!.payments[0]!,row={cardId:'c',bank:'Nubank',payment};
 expect(planAutoBillPayments([row,row],[],new Set(),data)).toMatchObject([{eventId:'e',cardId:'c'}]);
 expect(planAutoBillPayments([row,{...row,cardId:'outro'}],[],new Set(),data)).toEqual([]);
 expect(planAutoBillPayments([row],[],new Set(['c:payment']),data)).toEqual([]);
 expect(planAutoBillPayments([row],[{cardId:'c',paymentId:'payment',eventId:'e',date:'2026-12-01',amountCents:'10025'}],new Set(),data)).toEqual([]);
});
