import {describe,expect,it} from 'vitest';
import {parseSplit,serializeSplit,splitAmounts,suggestedPercent} from './money-split';

describe('divisão do dinheiro',()=>{
  it('a soma das partes fecha com a renda, sem perder centavos',()=>{
    const parts=splitAmounts({incomeCents:100001n,percent:suggestedPercent});
    expect(parts).toEqual({fixed:50000n,debt:20000n,leisure:15000n,save:15001n});
  });
  it('guarda e lê; recusa dados inválidos ou que não somam 100%',()=>{
    const split={incomeCents:300000n,percent:suggestedPercent};
    expect(parseSplit(serializeSplit(split))).toEqual(split);
    for(const raw of [null,'x','{"incomeCents":"0","percent":{}}',serializeSplit({incomeCents:1n,percent:{...suggestedPercent,save:5}})])expect(parseSplit(raw)).toBeNull();
  });
});
