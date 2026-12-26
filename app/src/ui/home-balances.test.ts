import {describe,expect,it} from 'vitest';
import {recoveryFixture} from '../../tests/recovery-fixture';
import {homeBalances} from './MobileHome';

describe('saldos do Início',()=>{
  const state=recoveryFixture();
  const confirmed=state.accounts[0]!,other=state.accounts[1]!;
  it('não mostra número quando falta conferir uma conta',()=>{
    const balances=homeBalances(state,'2026-10-26');
    expect(balances.free.cents).toBeTypeOf('bigint');
    expect(balances.reserved).toEqual({count:1,cents:undefined});
  });
  it('deixa contas restritas fora das duas somas',()=>{
    const restricted={...state,accounts:[confirmed,{...other,availability:'restricted' as const}]};
    const balances=homeBalances(restricted,'2026-10-26');
    expect(balances.free.count).toBe(1);
    expect(balances.reserved).toEqual({count:0,cents:0n});
  });
});
