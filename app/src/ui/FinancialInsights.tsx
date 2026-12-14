import {AnimatedMetric} from './motion';
import {NexoMonthField} from './NexoMonthField';
import {calendarReminders} from '../application/calendar-reminders';
import {percentLabel} from '../domain/management-kpis';
import {useEffect,useMemo,useState} from 'react';
import {liveQuery} from 'dexie';
import {formatBRL,type LocalFinancialState} from '../domain';
import {monthlyCashProjection,financialAlerts,investmentOverview,monthlyFinancialReport,financialReportCsv,monthlyReportJson} from '../domain/financial-insights';
import {LiabilityStore} from '../application/liability-store';
import {goalProgress,type LiabilityRecord,type Goal} from '../domain/liabilities';
import {formatFinancialDate} from './financial-view';
const monthLabel=(m:string)=>new Intl.DateTimeFormat('pt-BR',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T12:00:00Z'));
const stat=(label:string,value:bigint|string|null)=><div><span>{label}</span><strong><AnimatedMetric value={value??'A conciliar'}/></strong></div>;
function useCommitments(ownerId:string,serverId:string){
 const store=useMemo(()=>new LiabilityStore(ownerId,serverId),[ownerId,serverId]);
 const [records,setRecords]=useState<LiabilityRecord[]|null>(null),[error,setError]=useState(false);
 useEffect(()=>{setRecords(null);setError(false);const sub=liveQuery(()=>store.read()).subscribe({next:setRecords,error:()=>setError(true)});return()=>{sub.unsubscribe();};},[store]);
 return {records,error};
}
export function PlanningInsights({state,today,ownerId,serverId='local',onMovements}:{state:LocalFinancialState;today:string;ownerId:string;serverId?:string;onMovements:()=>void}){
 const [months,setMonths]=useState(6),[incomeReduction,setIncomeReduction]=useState(0),[expenseIncrease,setExpenseIncrease]=useState(0);
 const {records,error}=useCommitments(ownerId,serverId);
 const result=monthlyCashProjection(state,today,months,{incomeReduction,expenseIncrease});
 const base=monthlyCashProjection(state,today,months);
 const goals=records?.filter((r):r is Goal=>r.kind==='goal').map(g=>goalProgress(records,g,today));
 const goalMonthly=goals?.reduce((s,g)=>s+(g.monthly??0n),0n);
 const [reminderStatus,setReminderStatus]=useState('');
 const alert=financialAlerts(state,records??[],today);
 async function downloadReminders(){try{const ics=await calendarReminders(alert.items,today,serverId+':'+ownerId);const url=URL.createObjectURL(new Blob([ics],{type:'text/calendar;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='atlas-vencimentos.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setReminderStatus('Arquivo gerado. Importe-o em seu calendário e confira as notificações.');}catch{setReminderStatus('Não foi possível exportar os lembretes.');}}
 return <div className="financial-insights">
 <section className="flow-section" aria-label="Projeção mensal de caixa"><div className="section-heading insight-heading"><div><p className="section-kicker">Simulação · caixa livre</p><h2>Projeção de saldo futuro</h2></div><label>Horizonte<select value={months} onChange={e=>setMonths(Number(e.target.value))}><option value={3}>3 meses</option><option value={6}>6 meses</option><option value={12}>12 meses</option></select></label></div>
 <p className="form-note">Parte dos saldos livres conciliados de hoje. Não inclui investimentos, reservas, valores brutos de referência nem compromissos manuais que possam duplicar o caixa. A simulação não grava dados.</p>
 <div className="insight-controls"><label>Redução das receitas previstas: {incomeReduction}%<input type="range" min={0} max={50} step={5} value={incomeReduction} onChange={e=>setIncomeReduction(Number(e.target.value))}/></label><label>Aumento das despesas previstas: {expenseIncrease}%<input type="range" min={0} max={50} step={5} value={expenseIncrease} onChange={e=>setExpenseIncrease(Number(e.target.value))}/></label><button className="button button--secondary" type="button" onClick={()=>{setIncomeReduction(0);setExpenseIncrease(0);}}>Restaurar cenário</button></div>
 <div className="forecast-grid">{stat('Saldo livre atual',result.initialCents)}{stat('Saldo final estimado',result.rows.at(-1)?.balanceCents??null)}{stat('Cenário sem alterações',base.rows.at(-1)?.balanceCents??null)}{stat('Despesas vencidas no caixa',result.overdueCents)}</div>
 {!result.complete?<p className="warning-copy">Concilie todas as contas livres para calcular os saldos projetados.</p>:result.firstNegativeMonth?<p className="warning-copy" role="status">Risco de saldo negativo em {monthLabel(result.firstNegativeMonth)} neste cenário.</p>:null}
 <div className="insight-table-wrap"><table className="insight-table"><thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Saldo estimado</th></tr></thead><tbody>{result.rows.map(r=><tr key={r.month}><td>{monthLabel(r.month)}</td><td>{formatBRL(r.incomeCents)}</td><td>{formatBRL(r.expenseCents)}</td><td>{r.balanceCents===null?'—':formatBRL(r.balanceCents)}</td></tr>)}</tbody></table></div>
 {goalMonthly!==undefined?<><h3>Metas e capacidade de aporte</h3><div className="forecast-grid">{stat('Aportes mensais necessários às metas',goalMonthly)}{stat('Variação de caixa neste mês',result.rows[0]?.netCents??0n)}</div><p className="form-note">Comparação informativa: não desconta aportes do caixa nem cria transferências. Não inclui metas vencidas.</p></>:null}
 </section>
 <section className="flow-section" aria-label="Alertas de vencimentos"><div className="section-heading"><div><p className="section-kicker">Até {formatFinancialDate(alert.through)}</p><h2>Alertas de vencimentos</h2></div><button className="text-button" onClick={onMovements}>Conferir vencimentos no extrato</button></div>
 {error?<p role="alert">Não foi possível conferir metas e compromissos manuais.</p>:records===null?<p role="status">Conferindo compromissos locais…</p>:null}
 {alert.invalidLiabilities>0?<p role="alert">Existem vínculos de pagamento que precisam de revisão.</p>:null}
 <p className="form-note">Compromissos de caixa, faturas manuais e metas são apresentados separadamente para evitar dupla contagem. Alertas são exibidos ao abrir o Atlas. Exporte os próximos vencimentos para um calendário compatível com lembretes de um dia de antecedência, sem incluir nomes nem valores financeiros.</p>
 <button type="button" className="button button--secondary" disabled={records===null||error||!alert.items.some(i=>i.date>=today)} onClick={()=>void downloadReminders()}>Exportar lembretes para calendário</button>{reminderStatus?<p role="status">{reminderStatus}</p>:null}
 {alert.items.length===0?<p>Nenhum vencimento identificado no período.</p>:alert.items.map(a=><div className="obligation-row" key={a.kind+':'+a.id}><span><strong>{a.name}</strong><small>{a.kind==='cash'?'Caixa':a.kind==='liability'?'Compromisso manual':'Meta'} · {formatFinancialDate(a.date)} · {a.date<today?'Vencido':a.date===today?'Hoje':'Próximo'}</small></span><b>{formatBRL(a.amountCents)}</b></div>)}
 </section>
 <ReportPanel state={state} today={today}/>
 </div>;
}
export function ReportPanel({state,today}:{state:LocalFinancialState;today:string}){
 const [month,setMonth]=useState(today.slice(0,7));
 const report=monthlyFinancialReport(state,month,today);
 function exportClosing(){const url=URL.createObjectURL(new Blob([monthlyReportJson(report)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='atlas-fechamento-'+month+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function download(){const url=URL.createObjectURL(new Blob([financialReportCsv(report)],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='atlas-relatorio-'+month+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <section className="flow-section" aria-label="Relatório financeiro mensal"><div className="section-heading insight-heading"><div><p className="section-kicker">Realizado · regime de caixa</p><h2>Relatório financeiro</h2></div><NexoMonthField label="Mês do relatório" value={month} onChange={setMonth}/></div><div className="forecast-grid">{stat('Receitas',report.cash.incomeCents)}{stat('Despesas',report.cash.expenseCents)}{stat('Resultado',report.cash.resultCents)}{stat('Saldo contábil total na data de corte',report.recordedBalanceCents)}{stat('Saldo de investimentos na data de corte',report.investmentBalanceCents)}{stat('Aportes por transferência',report.investmentDepositsCents)}{stat('Resgates por transferência',report.investmentWithdrawalsCents)}</div><h3>Estornos, reembolsos e despesas compartilhadas</h3><div className="forecast-grid">{stat('Estornos bancários confirmados',report.bankRefundCents)}{stat('Devoluções e reembolsos líquidos',report.reimbursementCents)}{stat('Receitas sem reembolsos',report.incomeExcludingReimbursementsCents)}{stat('Saídas líquidas de reembolsos',report.expensesNetOfReimbursementsCents)}{stat('Taxa de economia de caixa',percentLabel(report.incomeExcludingReimbursementsCents>0n?report.cash.resultCents*10000n/report.incomeExcludingReimbursementsCents:null))}{stat('Despesas líquidas / receitas próprias',percentLabel(report.incomeExcludingReimbursementsCents>0n?report.expensesNetOfReimbursementsCents*10000n/report.incomeExcludingReimbursementsCents:null))}</div><p className="form-note">Apenas receitas classificadas em Reembolsos ou suas subcategorias. Registre o pagamento integral como despesa e o dinheiro devolvido como receita de reembolso quando recebido. Transferências próprias e pagamentos de cartão não são reembolsos. Esta visão por caixa pode incluir devoluções de meses anteriores; não representa custo pessoal por compra nem cria vínculos. O resultado de caixa acima permanece inalterado.</p><p className="form-note">{report.cutoff?(report.closedPeriod?'Mês encerrado no calendário':'Mês em andamento')+' · dados até '+formatFinancialDate(report.cutoff)+' · '+report.reconciledAccounts+' de '+report.accountCount+' contas com referência confirmada até a data.':'Mês futuro: não há fechamento realizado.'} Saldo contábil é reconstruído a partir do histórico disponível hoje; não é patrimônio líquido, cotação atual nem fechamento bloqueado. Investimentos já fazem parte do total.</p><div className="insight-table-wrap"><table className="insight-table"><thead><tr><th>Categoria</th><th>Receitas</th><th>Despesas</th></tr></thead><tbody>{report.groups.map((r,i)=><tr key={i}><td>{r.name}</td><td>{formatBRL(r.incomeCents)}</td><td>{formatBRL(r.expenseCents)}</td></tr>)}</tbody></table></div><p className="form-note">Somente liquidações até hoje. Transferências, ajustes e estimativas não entram no resultado.</p><button type="button" className="button button--secondary" onClick={download}>Exportar relatório CSV</button> <button type="button" className="button button--secondary" disabled={!report.cutoff} onClick={exportClosing}>Exportar fechamento JSON</button></section>;
}
export function InvestmentInsights({state,today}:{state:LocalFinancialState;today:string}){
 const [month,setMonth]=useState(today.slice(0,7));
 const view=investmentOverview(state,today,month);
 return <section className="flow-section investment-insights" aria-label="Patrimônio e aportes"><div className="section-heading insight-heading"><div><p className="section-kicker">Patrimônio registrado</p><h2>Visão consolidada dos investimentos</h2></div><NexoMonthField label="Movimentações do mês" value={month} onChange={setMonth}/></div>
 <div className="nexo-investment-hero"><span>Patrimônio atual conciliado</span><strong><AnimatedMetric value={view.totalCents??"A conciliar"}/></strong><small>Saldo registrado · não inclui cotações declaradas</small></div><div className="forecast-grid nexo-investment-metrics">{stat('Aportes por transferência',view.depositsCents)}{stat('Resgates por transferência',view.withdrawalsCents)}{stat('Ajustes de saldo',view.adjustmentsCents)}{stat('Outras receitas e despesas',view.otherCents)}</div>
 <p className="form-note">Aportes e resgates são transferências líquidas entre investimentos e demais contas. Ajustes não representam rentabilidade comprovada. As posições por ativo são controladas separadamente abaixo.</p>
 {view.totalCents!==null&&view.totalCents>0n&&view.rows.every(r=>r.balance>=0n)?<div className="investment-allocation">{view.rows.map(r=><div key={r.id}><div className="liability-toolbar"><span>{r.name}</span><b>{formatBRL(r.balance)}</b></div><progress max={10000} value={Number(r.balance*10000n/view.totalCents!)} aria-label={'Participação de '+r.name}/></div>)}</div>:null}
 </section>;
}
