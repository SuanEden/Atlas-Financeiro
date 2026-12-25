import {describe,expect,it} from 'vitest';
import {subscriptions} from './subscriptions';
import type {LocalFinancialState} from '../domain';

const state=(rows:[string,string,bigint][])=>({events:rows.map(([description,competenceDate,amountCents],i)=>({id:'e'+i,userId:'u',kind:'expense',status:'confirmed',description,competenceDate,amountCents}))}) as unknown as LocalFinancialState;
const monthly=(name:string,cents:bigint,months=['09','10','11']):[string,string,bigint][]=>months.map((m,i)=>[name+' '+i+'23','2026-'+m+'-05',cents]);

describe('assinaturas',()=>{
  it('reconhece a cobrança mensal mesmo com código diferente',()=>{
    expect(subscriptions(state(monthly('NETFLIX COM',3990n)),'u','2026-12-10').map(r=>r.cents)).toEqual([3990n]);
  });
  it('ignora o que parou, varia muito, repete no mês ou é Pix',()=>{
    const find=(rows:[string,string,bigint][])=>subscriptions(state(rows),'u','2026-12-10');
    expect(find(monthly('Antiga',1000n,['07','08','09']))).toEqual([]);
    expect(find([['Luz','2026-09-05',1000n],['Luz','2026-10-05',2000n],['Luz','2026-11-05',1000n]])).toEqual([]);
    expect(find([...monthly('Mercado',1000n),['Mercado','2026-11-20',1000n]])).toEqual([]);
    expect(find(monthly('Pix João',1000n))).toEqual([]);
  });
});
