import {describe,expect,it} from 'vitest';
import {formatBRL,realBRL,setMoneyHidden,HIDDEN_MONEY} from './money';

describe('olhinho',()=>{
 it('esconde só o valor de tela e devolve ao mostrar',()=>{
  setMoneyHidden(true);
  expect(formatBRL(12345n)).toBe(HIDDEN_MONEY);
  expect(realBRL(12345n)).toBe('R$ 123,45');
  setMoneyHidden(false);
  expect(formatBRL(12345n)).toBe('R$ 123,45');
 });
});
