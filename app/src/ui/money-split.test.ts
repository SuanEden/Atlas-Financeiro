import {describe,expect,it} from 'vitest';
import {parseSplit,serializeSplit,splitAmounts,suggestedPercent,unassigned} from './money-split';

describe('divisão do dinheiro',()=>{
  it('a soma das partes fecha com a renda, sem perder centavos',()=>{
    const parts=splitAmounts({incomeCents:100001n,percent:suggestedPercent});
    expect(parts).toEqual({fixed:50000n,debt:20000n,leisure:15000n,save:15001n});
  });
  it('usa o valor digitado no lugar da porcentagem e mostra o que sobra',()=>{
    const split={incomeCents:300000n,percent:suggestedPercent,fixed:{leisure:20000n}};
    expect(splitAmounts(split).leisure).toBe(20000n);
    expect(unassigned(split)).toBe(25000n);
    expect(parseSplit(serializeSplit(split))).toEqual(split);
    expect(parseSplit(serializeSplit({...split,fixed:{leisure:100000n}}))).toBeNull();
  });
  it('guarda e lê; recusa dados inválidos ou que passam da renda',()=>{
    const split={incomeCents:300000n,percent:suggestedPercent};
    expect(parseSplit(serializeSplit(split))).toEqual(split);
    for(const raw of [null,'x','{"incomeCents":"0","percent":{}}',serializeSplit({incomeCents:100000n,percent:{...suggestedPercent,save:50}})])expect(parseSplit(raw)).toBeNull();
  });
});
