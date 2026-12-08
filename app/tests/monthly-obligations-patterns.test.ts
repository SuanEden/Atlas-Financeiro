import {describe,it,expect} from 'vitest';
import {monthlyObligations} from '../src/domain/monthly-obligations';
import {eligiblePattern,patternKey,savePattern,readPatterns,findPattern,removePattern} from '../src/application/category-patterns';
describe('agenda mensal',()=>{it('separa vencidos, mês corrente e futuro sem duplicar e ignora acordos substituídos',()=>{
 const row=(date:string,remainingCents:bigint,paidCents=0n,superseded=false)=>({date,remainingCents,paidCents,superseded});
 const p=monthlyObligations([row('2026-11-20',50n),row('2026-12-05',100n,20n),row('2026-12-08',200n),row('2026-12-20',300n),row('2027-01-05',400n),row('2026-12-21',999n,0n,true)],'2026-12-08');
 expect([p.overdueTotal,p.currentToPay,p.currentTotal,p.currentPaid,p.futureTotal]).toEqual([150n,500n,600n,20n,400n]);
});});
describe('padrões explícitos',()=>{it('aceita PIX identificado, recusa descrição genérica e isola escopos',()=>{
 const data=new Map<string,string>();const storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',category={id,userId:id,name:'Dízimo',kind:'expense' as const};
 expect(eligiblePattern('PIX')).toBe(false);expect(eligiblePattern('PIX para igreja')).toBe(true);
 savePattern(storage,'a','PIX para Igreja',id);
 expect(findPattern(readPatterns(storage,'a'),'pix para igreja',[category])).toEqual(category);
 expect(findPattern(readPatterns(storage,'a'),'pix para outra igreja',[category])).toBeUndefined();
 expect(readPatterns(storage,'b')).toEqual([]);removePattern(storage,'a','PIX para igreja');expect(readPatterns(storage,'a')).toEqual([]);
 expect(patternKey('  DÍZIMO  ')).toBe('dizimo');
});});
