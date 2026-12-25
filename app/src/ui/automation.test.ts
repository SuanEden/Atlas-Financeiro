import {describe,expect,it} from 'vitest';
import {paymentLinkId,planAutoCategories,planAutoPayments,planAutoRefunds} from './automation';
import type {LocalFinancialState} from '../domain';
import type {LiabilityRecord} from '../domain/liabilities';

const owner='00000000-0000-4000-8000-000000000001';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const account=id(900);
const category=(n:number,name:string,parentId?:string)=>({id:id(n),userId:owner,name,kind:'expense',...(parentId?{parentId}:{})});
const event=(n:number,description:string,cents:bigint,extra:Record<string,unknown>={})=>({id:id(n),userId:owner,accountId:account,kind:'expense',status:'confirmed',certainty:'confirmed',source:'import',description,amountCents:cents,competenceDate:'2026-12-10',...extra});
const state=(events:ReturnType<typeof event>[],categories=[category(100,'Alimentação'),category(101,'Mercado',id(100)),category(102,'Restaurantes',id(100))])=>({
  accounts:[{id:account,userId:owner,name:'Conta',kind:'checking'}],categories,events,entityLifecycles:[],bankRefundLinks:[],outbox:[],
  settlements:events.map((e,i)=>({id:id(500+i),userId:owner,eventId:e.id,amountCents:e.amountCents,settlementDate:e.competenceDate,paymentDate:e.competenceDate})),
}) as unknown as LocalFinancialState;

describe('classificação automática',()=>{
  it('reconhece comida pelo nome e respeita o que a pessoa já decidiu',()=>{
    const data=state([event(1,'RESTAURANTE Sabor',3000n),event(2,'Supermercado Central',9000n),event(3,'Mercado Pago *loja',100n),event(4,'Pagamento de fatura',100n),event(5,'Restaurante X',100n)]);
    expect(planAutoCategories(data,owner,[{eventId:id(5),categoryId:null}]).updates).toEqual([{eventId:id(1),categoryId:id(102)},{eventId:id(2),categoryId:id(101)}]);
  });
  it('sem a subcategoria usa o grupo; sem o grupo, avisa em vez de inventar',()=>{
    expect(planAutoCategories(state([event(1,'Padaria do Zé',1n)]),owner,[]).updates).toEqual([{eventId:id(1),categoryId:id(100)}]);
    expect(planAutoCategories(state([event(1,'Drogaria Boa',1n)]),owner,[])).toEqual({updates:[],missing:['Saúde']});
  });
});

describe('estorno automático',()=>{
  const refund=()=>event(20,'Estorno compra loja',5000n,{kind:'income',competenceDate:'2026-12-12'});
  it('vincula quando há uma única compra do mesmo valor',()=>{
    const data=state([event(1,'Loja',5000n),event(2,'Outra',7000n),refund()]);
    expect(planAutoRefunds(data,owner,[],new Set())).toEqual([{refundId:id(20),expenseId:id(1)}]);
    expect(planAutoRefunds(data,owner,[],new Set([id(20)]))).toEqual([]);
  });
  it('não escolhe entre duas compras iguais',()=>{
    expect(planAutoRefunds(state([event(1,'Loja',5000n),event(2,'Loja',5000n),refund()]),owner,[],new Set())).toEqual([]);
  });
});

describe('pagamento de dívida automático',()=>{
  const debt={id:id(700),kind:'debt',name:'Emprestimo Carro',originalCents:'60000',balanceCents:'60000',chargesCents:'0',firstDue:'2026-12-10',installments:2} as LiabilityRecord;
  it('exige nome, valor exato e data próxima',()=>{
    const pay=(description:string,cents:bigint,date='2026-12-11')=>planAutoPayments([debt],state([event(1,description,cents,{competenceDate:date})]),owner,'2026-12-20');
    expect(pay('Parcela emprestimo carro',30000n).map(p=>p.target)).toEqual([id(700)+':0']);
    expect(pay('Parcela emprestimo carro',29900n)).toEqual([]);
    expect(pay('Parcela qualquer',30000n)).toEqual([]);
    expect(pay('Parcela emprestimo carro',30000n,'2026-11-01')).toEqual([]);
  });
  it('o identificador do vínculo é estável',async()=>{
    const first=await paymentLinkId(id(1),'x:0');
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await paymentLinkId(id(1),'x:0')).toBe(first);
  });
});
