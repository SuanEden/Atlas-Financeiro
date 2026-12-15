/** Hypothetical nominal simulation. No ledger, provider or storage writes. */
export function projectInvestment(initialCents:number,monthlyCents:number,annualRate:number,months:number,targetCents:number|null){
 if(!Number.isSafeInteger(initialCents)||initialCents<0||!Number.isSafeInteger(monthlyCents)||monthlyCents<0||!Number.isFinite(annualRate)||annualRate<=-100||annualRate>100||!Number.isInteger(months)||months<1||months>600||targetCents!==null&&(!Number.isSafeInteger(targetCents)||targetCents<0))throw new RangeError('Confira valores, taxa anual e prazo (1 a 600 meses).');
 const rate=Math.expm1(Math.log1p(annualRate/100)/12);
 let initialFactor=1,contributionFactor=0;
 for(let i=0;i<months;i++){initialFactor*=1+rate;contributionFactor=contributionFactor*(1+rate)+1;}
 const total=Math.round(initialCents*initialFactor+monthlyCents*contributionFactor);
 const contributed=initialCents+monthlyCents*months;
 const required=targetCents===null?null:Math.max(0,Math.ceil((targetCents-initialCents*initialFactor)/contributionFactor));
 if(!Number.isSafeInteger(total)||!Number.isSafeInteger(contributed)||required!==null&&!Number.isSafeInteger(required))throw new RangeError('Cenário acima do limite de cálculo.');
 return {total,contributed,estimatedReturn:total-contributed,requiredMonthly:required};
}

/** Checkpoints use the same nominal simulation, with no assumed market returns. */
export function projectInvestmentSeries(initialCents:number,monthlyCents:number,annualRate:number,months:number){
 const end=projectInvestment(initialCents,monthlyCents,annualRate,months,null);
 const step=Math.ceil(months/6),points=[{month:0,total:initialCents,contributed:initialCents,estimatedReturn:0}];
 for(let month=step;month<months;month+=step){const {total,contributed,estimatedReturn}=projectInvestment(initialCents,monthlyCents,annualRate,month,null);points.push({month,total,contributed,estimatedReturn});}
 points.push({month:months,total:end.total,contributed:end.contributed,estimatedReturn:end.estimatedReturn});return points;
}
