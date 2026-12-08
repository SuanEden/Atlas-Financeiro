import {expect,it} from 'vitest';
import {budgetRemaining,managementKpis,percentLabel,emergencyCoverage} from './management-kpis';
import type {FinancialDataset} from './models';
const data:FinancialDataset={accounts:[],categories:[{id:'p',userId:'u',name:'Alimentação',kind:'expense'},{id:'c',userId:'u',name:'Mercado',kind:'expense',parentId:'p'}],events:[],settlements:[],postings:[]};
it('não soma orçamento pai e filho, não inventa indicadores sem renda',()=>{
 expect(budgetRemaining(data,'2026-12','2026-12-07',[{categoryId:'p',month:'2026-12',limitCents:'5000'},{categoryId:'c',month:'2026-12',limitCents:'2000'}])).toEqual({limit:5000n,spent:0n,remaining:5000n,excluded:1});
 expect(managementKpis(data,'2026-12-07').savingsBasisPoints).toBeNull();
 expect(percentLabel(-1234n)).toBe('-12,34%');
});

it('não inventa cobertura sem meta e não usa mês parcialmente classificado',async()=>{
 const {emptyPlan}=await import('../planning/model');
 expect(emergencyCoverage(data,emptyPlan('u'),'2026-12-07')).toMatchObject({status:'goal',monthsHundredths:null});
 const goal={id:'g',name:'Reserva de emergência',targetCents:50000,deadline:null,priority:'high' as const,status:'active' as const,allocations:[]};
 expect(emergencyCoverage(data,{...emptyPlan('u'),goals:[goal]},'2026-12-07')).toMatchObject({status:'expenses',monthsHundredths:null});
});
