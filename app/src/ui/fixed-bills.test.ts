import {describe,expect,it} from 'vitest';
import {dismissFixedBill,planFixedBills,projectFixedBills} from './fixed-bills';
import {expenseCommitments} from '../domain/decision';
import type {LocalFinancialState} from '../domain';

const owner='00000000-0000-4000-8000-000000000001';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const rule=(n:number,description:string,cents:bigint)=>({id:id(n),userId:owner,accountId:id(900),kind:'expense',status:'planned',certainty:'estimated',source:'manual',description,amountCents:cents,competenceDate:'2026-11-10',
  recurrenceJson:JSON.stringify({frequency:'monthly',status:'active',startMonth:'2026-11',nextOccurrenceMonth:'2026-11',dueDayOfMonth:10,necessity:'essential',amountBasis:'fixed',firstOccurrence:'normal'})});
const paid=(n:number,description:string,cents:bigint,date='2026-12-11')=>({id:id(n),userId:owner,accountId:id(900),kind:'expense',status:'confirmed',certainty:'confirmed',source:'import',description,amountCents:cents,competenceDate:date});
const state=(...events:(ReturnType<typeof rule>|ReturnType<typeof paid>)[])=>({events,accounts:[],categories:[],bankRefundLinks:[],
  settlements:events.filter(e=>e.status==='confirmed').map((e,i)=>({id:id(500+i),userId:owner,eventId:e.id,amountCents:e.amountCents,settlementDate:e.competenceDate}))}) as unknown as LocalFinancialState;
const none={links:[],dismissed:[]};
const month={start:'2026-12-01',end:'2026-12-31'};

describe('baixa de conta fixa',()=>{
  const data=state(rule(1,'Conta de luz',10000n),paid(2,'Pagamento LUZ Energia',11500n));
  it('tira a conta do mês das pendências e desfazer devolve',()=>{
    const links=planFixedBills(data,owner,none);
    expect(links).toEqual([{eventId:id(2),ruleId:id(1),month:'2026-12'}]);
    expect(expenseCommitments(data,month,'2026-12-20')).toHaveLength(1);
    expect(expenseCommitments(projectFixedBills(data,owner,links),month,'2026-12-20')).toEqual([]);
    expect(planFixedBills(data,owner,dismissFixedBill({links,dismissed:[]},id(2)))).toEqual([]);
  });
  it('sem o nome, exige valor, conta e data iguais ao esperado',()=>{
    expect(planFixedBills(state(rule(1,'Internet',9990n),paid(2,'Provedor XYZ',9990n)),owner,none)).toHaveLength(1);
    expect(planFixedBills(state(rule(1,'Internet',9990n),paid(2,'Provedor XYZ',9990n,'2026-12-20')),owner,none)).toEqual([]);
  });
  it('não escolhe entre dois pagamentos nem aceita valor muito diferente',()=>{
    expect(planFixedBills(state(rule(1,'Conta de luz',10000n),paid(2,'Luz',10000n),paid(3,'Luz',10000n)),owner,none)).toEqual([]);
    expect(planFixedBills(state(rule(1,'Conta de luz',10000n),paid(2,'Lâmpada luz',3000n)),owner,none)).toEqual([]);
  });
});
