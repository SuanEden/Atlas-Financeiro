/* Datas estimadas (etapa 4 de docs/PLANO_CELULAR_E_GESTAO.md): quando as dívidas acabam e quando a
   reserva completa, com os valores da divisão do dinheiro. Sem juros futuros nem rendimento. */
export type ForecastInput={today:string;debtCents:bigint;debtMonthlyCents:bigint;saveMonthlyCents:bigint;reserveTargetCents:bigint;reserveSavedCents:bigint};
export type Forecast={debtEnd:string|null|undefined;reserveEnd:string|null|undefined};
const LIMIT=600;

export function addMonth(month:string,count:number){return new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7))-1+count,1)).toISOString().slice(0,7);}

/** undefined: não há o que alcançar. null: com os valores atuais não chega. Senão, o mês (AAAA-MM). */
export function forecast(input:ForecastInput):Forecast{
  const month=input.today.slice(0,7);
  let debt=input.debtCents,reserve=input.reserveSavedCents;
  let debtEnd:string|null|undefined=debt>0n?null:undefined;
  let reserveEnd:string|null|undefined=input.reserveTargetCents>input.reserveSavedCents?null:undefined;
  for(let index=0;index<LIMIT&&(debtEnd===null||reserveEnd===null);index++){
    let free=input.saveMonthlyCents;
    /* quitadas as dívidas, o valor delas passa a engordar a reserva */
    const paid=debt<input.debtMonthlyCents?debt:input.debtMonthlyCents;
    debt-=paid;free+=input.debtMonthlyCents-paid;
    if(debtEnd===null&&debt===0n)debtEnd=addMonth(month,index);
    reserve+=free;
    if(reserveEnd===null&&reserve>=input.reserveTargetCents)reserveEnd=addMonth(month,index);
  }
  return {debtEnd,reserveEnd};
}
const names=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
export const monthLabelLong=(month:string)=>(names[Number(month.slice(5,7))-1]??month)+' de '+month.slice(0,4);
