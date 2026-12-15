import {useState} from 'react';
import {formatBRL,parseBRL} from '../domain';
import {NexoSelect} from '../ui/NexoSelect';
import {sumGoalAllocations,type FinancialPlan} from './model';
import {projectInvestment} from './investment-projection';
const money=(c:number)=>formatBRL(BigInt(c));
export function InvestmentPlanSimulator({plan}:{plan:FinancialPlan}){
 const [goalId,setGoalId]=useState(''),[initial,setInitial]=useState(''),[monthly,setMonthly]=useState(''),[annual,setAnnual]=useState('0'),[months,setMonths]=useState('12');
 const goal=plan.goals.find(g=>g.id===goalId);
 let result:ReturnType<typeof projectInvestment>|null=null,error='';
 try{if(initial.trim()&&monthly.trim()&&annual.trim()&&months.trim())result=projectInvestment(Number(parseBRL(initial)),Number(parseBRL(monthly)),Number(annual.replace(',','.')),Number(months),goal?.targetCents??null);}catch(e){error=e instanceof Error?e.message:'Cenário inválido.';}
 return <section className="nexo-investment-planning" aria-labelledby="investment-plan-heading"><div className="section-heading"><div><p className="section-kicker">Objetivos e aportes</p><h2 id="investment-plan-heading">Simulador de investimentos</h2></div></div>
 <p className="form-note">Use uma meta existente ou cadastre uma abaixo. Os valores desta simulação são hipóteses, não saldos ou aportes realizados. A meta e o prazo são salvos no Planejamento financeiro; o cenário é temporário.</p>
 <div className="planning-grid"><label>Meta de investimento<NexoSelect aria-label="Meta de investimento" value={goalId} onChange={e=>setGoalId(e.target.value)}><option value="">Sem meta vinculada</option>{plan.goals.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</NexoSelect></label>
 <label>Capital inicial (R$)<input inputMode="decimal" value={initial} placeholder="0,00" onChange={e=>setInitial(e.target.value)}/></label>
 <label>Aporte mensal simulado (R$)<input inputMode="decimal" value={monthly} placeholder="0,00" onChange={e=>setMonthly(e.target.value)}/></label>
 <label>Rentabilidade anual hipotética (%)<input type="text" inputMode="decimal" value={annual} onChange={e=>setAnnual(e.target.value)}/></label>
 <label>Prazo simulado (meses)<input type="number" min={1} max={600} step={1} value={months} onChange={e=>setMonths(e.target.value)}/></label></div>
 {goal?<div className="nexo-analysis-panel"><h3>{goal.name}</h3><div className="nexo-analysis-grid"><div className="nexo-analysis-card"><span>Reserva vinculada</span><strong>{money(sumGoalAllocations(goal))}</strong><small>Anotação, não patrimônio investido.</small></div><div className="nexo-analysis-card"><span>Valor-alvo</span><strong>{goal.targetCents===null?'A definir':money(goal.targetCents)}</strong><small>{goal.deadline??'Sem prazo registrado'}</small></div></div>{goal.targetCents!==null&&goal.targetCents>0?<><progress max={100} value={Math.min(100,sumGoalAllocations(goal)/goal.targetCents*100)} aria-label={'Progresso vinculado '+goal.name}/><p className="form-note">Faltam {money(Math.max(0,goal.targetCents-sumGoalAllocations(goal)))} em reservas vinculadas. O cenário abaixo é independente: informe capital, aporte e taxa para projetar.</p></>:null}</div>:null}
 {error?<p role="alert" className="form-error">{error}</p>:null}
 {result?<div className="forecast-grid" aria-live="polite"><div><span>Montante projetado</span><strong>{money(result.total)}</strong></div><div><span>Total de capital e aportes</span><strong>{money(result.contributed)}</strong></div><div><span>Variação hipotética</span><strong>{money(result.estimatedReturn)}</strong></div><div><span>Aporte mensal para o objetivo</span><strong>{result.requiredMonthly===null?'Defina uma meta':money(result.requiredMonthly)}</strong></div></div>:<p className="form-note">Informe capital inicial e aporte mensal para simular.</p>}
 <p className="form-note">Capitalização mensal equivalente à taxa anual informada; aportes ao fim de cada mês. Não inclui impostos, inflação, taxas ou risco. Não é uma promessa de rendimento.</p></section>;
}
