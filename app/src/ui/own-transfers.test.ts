import {describe,expect,it} from 'vitest';
import {dismissOwnTransfer,planOwnTransfers,projectOwnTransfers} from './own-transfers';
import {calculateCashTotals,type LocalFinancialState} from '../domain';

const owner='00000000-0000-4000-8000-000000000001';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const event=(n:number,kind:'income'|'expense',account:number,description='Pix transferência',cents=5000n)=>({id:id(n),userId:owner,accountId:id(account),kind,status:'confirmed',certainty:'confirmed',source:'import',description,amountCents:cents,competenceDate:'2026-12-10'});
const state=(events:ReturnType<typeof event>[])=>({events,accounts:[],categories:[],bankRefundLinks:[],
  settlements:events.map((e,i)=>({id:id(500+i),userId:owner,eventId:e.id,amountCents:e.amountCents,settlementDate:e.competenceDate}))}) as unknown as LocalFinancialState;
const none={links:[],dismissed:[]};

describe('transferência entre contas próprias',()=>{
  const data=state([event(1,'expense',900),event(2,'income',901)]);
  it('marca o par e tira os dois dos totais; desfazer não volta a marcar',()=>{
    const links=planOwnTransfers(data,owner,none);
    expect(links).toEqual([{outId:id(1),inId:id(2)}]);
    const totals=calculateCashTotals(projectOwnTransfers(data,owner,links),{start:'2026-12-01',end:'2026-12-31'});
    expect([totals.incomeCents,totals.expenseCents]).toEqual([0n,0n]);
    const undone=dismissOwnTransfer({links,dismissed:[]},id(2));
    expect(undone.links).toEqual([]);
    expect(planOwnTransfers(data,owner,undone)).toEqual([]);
  });
  it('não age na mesma conta, em valor diferente, com dúvida ou em compra',()=>{
    const plan=(...events:ReturnType<typeof event>[])=>planOwnTransfers(state(events),owner,none);
    expect(plan(event(1,'expense',900),event(2,'income',900))).toEqual([]);
    expect(plan(event(1,'expense',900),event(2,'income',901,'Pix',4999n))).toEqual([]);
    expect(plan(event(1,'expense',900),event(2,'income',901),event(3,'income',902))).toEqual([]);
    expect(plan(event(1,'expense',900),event(3,'expense',902),event(2,'income',901))).toEqual([]);
    expect(plan(event(1,'expense',900,'Pix Mercado Bom'),event(2,'income',901))).toEqual([]);
    expect(plan(event(1,'expense',900,'Aluguel'),event(2,'income',901))).toEqual([]);
  });
});
