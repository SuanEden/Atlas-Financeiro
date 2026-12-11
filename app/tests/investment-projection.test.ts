import {describe,it,expect} from 'vitest';
import {projectInvestment} from '../src/planning/investment-projection';
describe('simulação de investimentos',()=>{
 it('separa capital, aportes e objetivo sem presumir rentabilidade',()=>{expect(projectInvestment(10000,10000,0,12,250000)).toEqual({total:130000,contributed:130000,estimatedReturn:0,requiredMonthly:20000});});
 it('capitaliza a taxa efetiva anual e calcula aporte necessário',()=>{expect(projectInvestment(100000,0,10,12,null).total).toBe(110000);expect(projectInvestment(0,10000,12,12,120000).requiredMonthly).toBeLessThan(10000);});
 it('recusa entradas inválidas e preserva perdas hipotéticas',()=>{expect(()=>projectInvestment(-1,100,0,12,null)).toThrow();expect(()=>projectInvestment(0,100,0,0,null)).toThrow();expect(projectInvestment(100000,0,-10,12,null).estimatedReturn).toBe(-10000);});
});
