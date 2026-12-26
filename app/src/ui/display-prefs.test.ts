import {describe,expect,it} from 'vitest';
import {maskMoney} from './display-prefs';

describe('esconder valores',()=>{
  it('troca só os valores em reais',()=>{
    expect(maskMoney('Pode gastar mais R$ 2.500,00 até 31/12, cerca de R$ 416,66 por dia.')).toBe('Pode gastar mais R$ •••• até 31/12, cerca de R$ •••• por dia.');
    expect(maskMoney('-R$ 10,00 · R$\u00a01.000,5 · 25,00%')).toBe('R$ •••• · R$ •••• · 25,00%');
    expect(maskMoney('Valor em reais (R$)')).toBe('Valor em reais (R$)');
  });
});
