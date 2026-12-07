import {expect,it} from 'vitest';
import {dateInPeriod,isWholeMonth,maskBrazilianDate,parseBrazilianDate,periodLabel,presetPeriod,validPeriod} from './smart-period';
it('atalhos usam meses completos e atravessam o ano corretamente',()=>{
 expect(presetPeriod('2026-01-07','previous')).toEqual({start:'2025-12-01',end:'2025-12-31'});
 expect(presetPeriod('2026-01-07','last3')).toEqual({start:'2025-11-01',end:'2026-01-31'});
 expect(presetPeriod('2026-01-07','last6')).toEqual({start:'2025-08-01',end:'2026-01-31'});
 expect(presetPeriod('2028-02-07','current')).toEqual({start:'2028-02-01',end:'2028-02-29'});
 expect(presetPeriod('2026-12-07','year')).toEqual({start:'2026-01-01',end:'2026-12-31'});
});
it('valida formato brasileiro, datas reais, ordem e limites inclusivos',()=>{
 expect(maskBrazilianDate('01022028')).toBe('01/02/2028');
 expect(parseBrazilianDate('29/02/2028')).toBe('2028-02-29');
 expect(()=>parseBrazilianDate('29/02/2026')).toThrow();
 expect(()=>parseBrazilianDate('31/04/2026')).toThrow();
 expect(()=>parseBrazilianDate('2026-12-07')).toThrow();
 expect(()=>validPeriod('2026-12-31','2026-12-01')).toThrow();
 const p=validPeriod('2026-11-01','2026-12-31');
 expect(dateInPeriod('2026-11-01',p)).toBe(true);expect(dateInPeriod('2026-12-31',p)).toBe(true);
 expect(dateInPeriod('2027-01-01',p)).toBe(false);
 expect(dateInPeriod('2027-01-01',null)).toBe(true);
 expect(periodLabel(p)).toBe('01/11/2026 – 31/12/2026');
 expect(isWholeMonth(p)).toBe(false);expect(periodLabel(presetPeriod('2026-12-07','current'))).toBe('Dezembro de 2026');
});
