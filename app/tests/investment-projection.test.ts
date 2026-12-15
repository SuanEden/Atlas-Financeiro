import {describe,it,expect} from 'vitest';
import {projectInvestment,projectInvestmentSeries} from '../src/planning/investment-projection';
describe('simulação de investimentos',()=>{
 it('separa capital, aportes e objetivo sem presumir rentabilidade',()=>{expect(projectInvestment(10000,10000,0,12,250000)).toEqual({total:130000,contributed:130000,estimatedReturn:0,requiredMonthly:20000});});
 it('capitaliza a taxa efetiva anual e calcula aporte necessário',()=>{expect(projectInvestment(100000,0,10,12,null).total).toBe(110000);expect(projectInvestment(0,10000,12,12,120000).requiredMonthly).toBeLessThan(10000);});
 it('recusa entradas inválidas e preserva perdas hipotéticas',()=>{expect(()=>projectInvestment(-1,100,0,12,null)).toThrow();expect(()=>projectInvestment(0,100,0,0,null)).toThrow();expect(projectInvestment(100000,0,-10,12,null).estimatedReturn).toBe(-10000);});
});

it('mostra marcos sem inventar retornos e preserva o prazo e o total da simulação',()=>{const series=projectInvestmentSeries(10000,10000,0,13);expect(series[0]).toEqual({month:0,total:10000,contributed:10000,estimatedReturn:0});expect(series.at(-1)).toEqual({month:13,total:140000,contributed:140000,estimatedReturn:0});expect(series.every(p=>p.estimatedReturn===0)).toBe(true);expect(projectInvestmentSeries(100000,0,-10,12).at(-1)?.total).toBe(90000);expect(projectInvestmentSeries(0,100,0,1)).toHaveLength(2);});
