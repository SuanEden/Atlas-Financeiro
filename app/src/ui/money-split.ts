/* Divisão do dinheiro (etapa 3 de docs/PLANO_CELULAR_E_GESTAO.md). É um planejamento escolhido pela
   pessoa e guardado neste aparelho; não cria lançamentos nem altera saldos. */
import {calculateCashTotals,type LocalFinancialState} from '../domain';
import {previousMonth} from './month-report';

export const splitGroups=[
  {key:'fixed',label:'Contas fixas'},
  {key:'debt',label:'Pagar dívidas'},
  {key:'leisure',label:'Lazer'},
  {key:'save',label:'Juntar e investir'},
] as const;
export type SplitKey=typeof splitGroups[number]['key'];
export type MoneySplit={incomeCents:bigint;percent:Record<SplitKey,number>};
export const suggestedPercent:Record<SplitKey,number>={fixed:50,debt:20,leisure:15,save:15};

export const splitKey=(ownerId:string,serverId:string)=>'atlas:money-split:v1:'+encodeURIComponent(serverId)+':'+ownerId;
export const totalPercent=(percent:Record<SplitKey,number>)=>splitGroups.reduce((sum,g)=>sum+percent[g.key],0);
const validPercent=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=100;

export function parseSplit(raw:string|null):MoneySplit|null{
  if(raw===null)return null;
  try{
    const data=JSON.parse(raw) as {incomeCents?:unknown;percent?:Record<string,unknown>};
    if(typeof data.incomeCents!=='string'||!/^[1-9]\d{0,10}$/.test(data.incomeCents))return null;
    const percent={} as Record<SplitKey,number>;
    for(const g of splitGroups){const value=data.percent?.[g.key];if(!validPercent(value))return null;percent[g.key]=value;}
    return totalPercent(percent)===100?{incomeCents:BigInt(data.incomeCents),percent}:null;
  }catch{return null;}
}
export const serializeSplit=(split:MoneySplit)=>JSON.stringify({incomeCents:split.incomeCents.toString(),percent:split.percent});

/* os centavos que sobram do arredondamento vão para "juntar", para a soma fechar com a renda */
export function splitAmounts(split:MoneySplit):Record<SplitKey,bigint>{
  const part=(key:SplitKey)=>split.incomeCents*BigInt(split.percent[key])/100n;
  const fixed=part('fixed'),debt=part('debt'),leisure=part('leisure');
  return {fixed,debt,leisure,save:split.incomeCents-fixed-debt-leisure};
}
export function lastMonthIncome(state:LocalFinancialState,today:string){
  const month=previousMonth(today.slice(0,7));
  const end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
  return calculateCashTotals(state,{start:month+'-01',end}).incomeCents;
}
