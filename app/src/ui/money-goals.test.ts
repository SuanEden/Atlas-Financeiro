import {describe,expect,it} from 'vitest';
import {forecast,monthLabelLong} from './money-goals';
const base={today:'2026-12-25',debtCents:120000n,debtMonthlyCents:60000n,saveMonthlyCents:40000n,reserveTargetCents:300000n,reserveSavedCents:0n};

describe('datas estimadas',()=>{
  it('a parcela das dívidas vai para a reserva depois de quitar',()=>{
    // dez e jan: 400 por mês; fev em diante: 1.000 por mês
    expect(forecast(base)).toEqual({debtEnd:'2027-01',reserveEnd:'2027-04'});
  });
  it('sem dívida, sem meta pendente ou sem valor separado',()=>{
    expect(forecast({...base,debtCents:0n,reserveSavedCents:300000n})).toEqual({debtEnd:undefined,reserveEnd:undefined});
    expect(forecast({...base,debtMonthlyCents:0n,saveMonthlyCents:0n})).toEqual({debtEnd:null,reserveEnd:null});
    expect(monthLabelLong('2027-03')).toBe('março de 2027');
  });
});
