import {MobileHome,usePhone,homeBalances} from './MobileHome';
import {PhoneRow,Sheet,MonthHero,movementLook,accountIcon,merchantName,paymentMethod,shortMethod,MovementDetail} from './PhoneLists';
import {TabMark as SegmentMark} from './tab-motion';
import { ArrowLeft,SlidersHorizontal} from 'lucide-react';
import {SubscriptionsCard} from './SubscriptionsCard';
import {PhoneCategories} from './PhoneCategories';
import {Fold} from './PhoneFold';
import {Layers} from 'lucide-react';
import {PhonePlanningOverview} from './PhonePlanning';
import {SpendingAlert} from './SpendingAlert';
import {MonthReport} from './MonthReport';
import {MoneySplitCard,MoneySplitDialog,useMoneySplit} from './MoneySplit';
import {normalizeSearch} from './financial-search';
import {AnimatedMetric} from './motion';
import {pluggyMappingKey} from '../application/pluggy-mapping-key';
import {CleanInitializationPanel} from './CleanInitializationPanel';
import {invoiceDescription} from '../application/keyword-rules';
import {NexoMonthField} from './NexoMonthField';
import {CreditCard as InvoiceActionIcon} from 'lucide-react';
import {Tag as CategoryActionIcon,Pencil as EditActionIcon,RotateCcw as RefundActionIcon,Link2 as LinkActionIcon,Unlink2 as UnlinkActionIcon,CheckCircle2 as ConfirmedActionIcon} from 'lucide-react';
import {looksLikeBankRefund,confirmedBankRefunds,bankRefundsInPeriod} from '../domain/bank-refunds';
import {isRemovedAccount,type RemovedAccount} from '../application/removed-accounts';
import {canReclassify} from '../application/category-overrides';
import { NexoSelect } from './NexoSelect';
import {FinancialSearch} from './FinancialSearch';
import {SmartPeriodPicker} from './SmartPeriodPicker';
import {dateInPeriod,periodLabel,presetPeriod} from './smart-period';
import {financialMonthPeriod} from './financial-view';
import type {DatePeriod} from '../domain';
import {PersonalPlanning,type PersonalPlanningTab} from '../planning/PersonalPlanning';
import {PlanningRegistrySummary} from '../planning/PlanningRegistrySummary';
import type {PlanningCloudPort} from '../planning/cloud-model';
import {financialActions} from '../application/nexos-actions';
import type {AuxiliarySnapshotSyncView} from './use-auxiliary-sync';
import {CompleteBackupPanel} from './CompleteBackupPanel';
import {AssetPositionsPanel} from './AssetPositionsPanel';
import {BankReconciliationBackupPanel} from './BankReconciliationBackupPanel';
import {PlanningInsights,InvestmentInsights} from './FinancialInsights';
import {ManagementSummary} from './ManagementSummary';
import type {LiabilitySyncView} from './use-liability-sync';
import {LiabilitySyncPanel} from './LiabilitySyncPanel';
import type { BudgetSyncView } from './use-budget-sync';
import {BudgetBackupPanel} from './BudgetBackupPanel';
import { CategoryLibrary } from './CategoryLibrary';
import { classificationQueue } from './classification';
import {GoalsPanel} from './GoalsPanel';
import {LiabilityPanel,LiabilityBackupPanel} from './LiabilityPanel';
import { MonthlyBudget,LocalBudgetExport } from './MonthlyBudget';
import {TabMark,useTabSlide} from './tab-motion';
import { NexoTasksLink } from './NexoTasksLink';
import { UnifiedSyncBackupPanel } from './UnifiedSyncBackupPanel';
import { FinanceCharts } from './FinanceCharts';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Download,
  Upload,
  ChevronRight,
  FlaskConical,
  FolderOpen,
  History,
  Plus,
  Pencil,
  Trash2,
  RefreshCcw,
  ShieldCheck,
  PiggyBank,
  WalletCards,
  LayoutDashboard,
  Target,
  CreditCard,
  CalendarDays,
  PieChart,
  Search,
  RotateCcw,
} from 'lucide-react';
import {Fragment,useEffect,useRef, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { RecoveryPanel } from './RecoveryPanel';
import {
  calculateAccountBalance,
  calculateSafeSpend,
  calculateCashTotals,
  calculateFinancialForecast,
  calculateFinancialForecastForPeriod,
  hasReconciledOpeningBalance,
  getAccountReconciliation,
  isEntitySelectable,
  parseMonthlyRecurrenceRule,
  formatBRL,
  type FinancialEvent,
  type LocalFinancialState,
} from '../domain';
import { backupFilename, serializeLocalBackup } from '../backup';
import { groupMovementHistory, activeEventIds, accountKindLabels, availabilityLabels, eventAmountSign, eventLabel, eventStatusLabel, formatFinancialDate, isRecurringTemplate } from './financial-view';

type Page = 'dashboard' | 'movements' | 'accounts' | 'categories' | 'backup';

interface DashboardProps {
  intelligence?:ReactNode;
  userId: string;
  integration?:boolean;
  serverId?:string;
  budgetSync?:BudgetSyncView;
  automationNote?:ReactNode;
  state: LocalFinancialState;
  today: string;
  onAddAccount: () => void;
  onAddTransaction: () => void;
  onNavigate: (page: Page) => void;
  onReviewExpenses?:()=>void;
  onLimits?:()=>void; onBanks?:()=>void; onSaveMoney?:()=>void; onFinancialAction?:(destination:'review'|'planning'|'accounts'|'backup')=>void;
}

export function Dashboard({ state, today, userId, onAddAccount, onAddTransaction, onNavigate, onReviewExpenses,onFinancialAction, onLimits, onBanks, onSaveMoney, integration=false, serverId='local', budgetSync,intelligence,automationNote }: DashboardProps) {
  const [period,setPeriod]=useState<DatePeriod>(()=>presetPeriod(today,'current'));
  /* no celular o Início abre resumido; sem contas, mostra o primeiro passo de sempre */
  const [fullReport,setFullReport]=useState(false);
  const [monthlyReport,setMonthlyReport]=useState(false);
  const [split,saveSplit]=useMoneySplit(userId,serverId);
  const [editingSplit,setEditingSplit]=useState(false);
  const phone=usePhone()&&state.accounts.length>0;
  const summary=phone&&!fullReport;
  // Cash and forecast use the same selected inclusive interval.
  const selectedMonth=period.end.slice(0,7);
  const cash = calculateCashTotals(state, period);
  const refundCents=bankRefundsInPeriod(state,period.start,period.end);
  const forecast = calculateFinancialForecastForPeriod(state,period);
  const safe = calculateSafeSpend(state,today);
  const actions=financialActions(state,today);
  const activeIds = activeEventIds(state);
  const uncategorized=state.events.filter(e=>activeIds.has(e.id)&&e.kind==='expense'&&!e.categoryId&&!e.recurrenceJson);
  const recent = [...state.events]
    .filter((event) => activeIds.has(event.id) && !isRecurringTemplate(event))
    .sort((left, right) => right.competenceDate.localeCompare(left.competenceDate))
    .slice(0, 4);

  const balanceFor = (accountId: string) => calculateAccountBalance(state, accountId);
  const reconciled = (accountId: string) => hasReconciledOpeningBalance(state, accountId);
  const bankAccounts = state.accounts.filter((account) => ['checking', 'savings', 'digital'].includes(account.kind));
  const cashAccounts = state.accounts.filter((account) => account.kind === 'cash');
  const transportAccounts = state.accounts.filter((account) => account.kind === 'transport');
  const freeAccounts = state.accounts.filter((account) => account.availability === 'free');
  const receiptAccount = state.accounts.find((account) => account.kind === 'other' && account.availability === 'reserved' && account.name.trim().toLocaleLowerCase('pt-BR') === 'recebimentos a conciliar');
  const reservedAccounts = state.accounts.filter((account) => account.availability === 'reserved' && account.id !== receiptAccount?.id);
  const bankComplete = bankAccounts.length > 0 && bankAccounts.every((account) => reconciled(account.id));
  const cashComplete = cashAccounts.length > 0 && cashAccounts.every((account) => reconciled(account.id));
  const transportComplete = transportAccounts.length > 0 && transportAccounts.every((account) => reconciled(account.id));
  const freeComplete = freeAccounts.length > 0 && freeAccounts.every((account) => reconciled(account.id));
  const reservedComplete = reservedAccounts.length === 0 || reservedAccounts.every((account) => reconciled(account.id));
  const bankBalance = bankAccounts.filter((account) => reconciled(account.id)).reduce((sum, account) => sum + balanceFor(account.id), 0n);
  const physicalCash = cashAccounts.filter((account) => reconciled(account.id)).reduce((sum, account) => sum + balanceFor(account.id), 0n);
  const transportBalance = transportAccounts.filter((account) => reconciled(account.id)).reduce((sum, account) => sum + balanceFor(account.id), 0n);
  const available = freeAccounts.filter((account) => reconciled(account.id)).reduce((sum, account) => sum + balanceFor(account.id), 0n);
  const reservedBalance = reservedAccounts.filter((account) => reconciled(account.id)).reduce((sum, account) => sum + balanceFor(account.id), 0n);
  const investments = state.accounts.filter((account) => account.kind === 'investment');
  const investmentTotal = investments.reduce((sum, account) => sum + balanceFor(account.id), 0n);
  const allAccountsComplete = state.accounts.length > 0 && state.accounts.every((account) => reconciled(account.id));
  const totalReconciled = state.accounts.reduce((sum, account) => sum + balanceFor(account.id), 0n);
  const projectedBalance = freeComplete && period.start===presetPeriod(today,'current').start && period.end===presetPeriod(today,'current').end ? available + forecast.projectedCashChangeCents : undefined;
  const obligations = forecast.items.filter((item) => item.obligation).slice(0, 5);
  const grossForecast = forecast.recurringGrossIncomeCents > 0n ? forecast.recurringGrossIncomeCents : forecast.grossIncomeReferenceCents;
  const grossLabel = forecast.recurringGrossIncomeCents > 0n ? 'Salário bruto previsto no período' : 'Salário bruto de referência';
  const proratedUnknown = state.events.filter((event) => activeIds.has(event.id) && event.recurrenceJson !== undefined).flatMap((event) => {
    const rule = parseMonthlyRecurrenceRule(event.recurrenceJson);
    return rule?.firstOccurrence === 'prorated_unknown' && rule.firstOccurrenceMonth !== undefined ? [{ description: event.description, month: rule.firstOccurrenceMonth }] : [];
  });

  return (
    <div className="page-content dashboard-workspace" data-summary={summary?'':undefined}>
      <PageHeading title="Visão geral" subtitle="Saldos, movimentações e previsões em um só lugar." action={<button className="button button--primary" onClick={onAddTransaction} disabled={state.accounts.length === 0}><Plus size={18} />Novo lançamento</button>} />
      {monthlyReport?<MonthReport state={state} today={today} onClose={()=>setMonthlyReport(false)}/>:null}
      {editingSplit?<MoneySplitDialog split={split} state={state} today={today} ownerId={userId} serverId={serverId} onSave={saveSplit} onClose={()=>setEditingSplit(false)}/>:null}
      {!summary?<>{automationNote}<SpendingAlert state={state} today={today} onReport={()=>setMonthlyReport(true)}/><SubscriptionsCard state={state} owner={userId} today={today}/></>:null}
      {summary?<MobileHome state={state} today={today} ownerId={userId} serverId={serverId} {...(budgetSync?{budgetSync}:{})} pending={onFinancialAction?actions.length:0} onAccounts={()=>onNavigate('accounts')} onMovements={()=>onNavigate('movements')} onPlanning={()=>onLimits?onLimits():onNavigate('movements')} {...(onBanks?{onBanks}:{})} {...(onSaveMoney?{onSave:onSaveMoney}:{})} onReport={()=>setMonthlyReport(true)} note={<>{automationNote}<SpendingAlert state={state} today={today} onReport={()=>setMonthlyReport(true)}/></>} subscriptions={<SubscriptionsCard state={state} owner={userId} today={today}/>} split={<MoneySplitCard split={split} state={state} today={today} ownerId={userId} serverId={serverId} onEdit={()=>setEditingSplit(true)}/>} onFull={()=>{setFullReport(true);window.scrollTo(0,0);}}/>:null}
      {phone&&fullReport?<button type="button" className="mobile-home-back" onClick={()=>{setFullReport(false);window.scrollTo(0,0);}}>Voltar ao resumo</button>:null}
      <section className="balance-hero dashboard-balance" aria-labelledby="balance-hero-title">
        <div className="balance-hero-content">
          <span className="balance-hero-kicker"><span className="balance-hero-dot" />Seu dinheiro disponível</span>
          <h2 id="balance-hero-title">{freeComplete ? <AnimatedMetric value={available}/> : 'Saldo a conciliar'}</h2>
          <p>{freeComplete ? 'Soma das contas livres com saldo conciliado.' : 'Concilie suas contas para visualizar o valor disponível.'}</p>
          <div className="balance-hero-actions"><button className="balance-hero-action" type="button" onClick={() => onNavigate('accounts')}><WalletCards size={17}/>Ver contas</button><button className="balance-hero-action balance-hero-action--soft" type="button" onClick={() => onNavigate('movements')}><ArrowLeftRight size={17}/>Ver extrato</button></div>
        </div>
        <div className="balance-hero-aside" aria-hidden="true"><span className="balance-hero-orbit balance-hero-orbit--one"/><span className="balance-hero-orbit balance-hero-orbit--two"/><svg className="balance-hero-symbol" viewBox="80 120 242 142" aria-hidden="true" focusable="false"><path fill="currentColor" d="M83 236 Q83 230 89 216 L113 151 Q124 123 151 123 L170 123 Q177 123 184 131 L247 192 L265 140 Q269 127 280 127 H300 Q323 127 318 150 L292 226 Q280 259 252 259 H236 Q229 259 222 252 L160 191 L140 245 Q135 258 126 258 H101 Q82 258 83 236Z"/></svg></div>
      </section>
      {state.accounts.length === 0 ? <EmptyPanel icon={<WalletCards />} title="Comece criando sua primeira conta" description="Depois, concilie o saldo atual para habilitar o saldo disponível e o saldo projetado." action="Criar minha primeira conta" onAction={onAddAccount} /> : null}
      <div className="dashboard-quick-actions" aria-label="Ações rápidas">
        <button type="button" onClick={onAddTransaction} disabled={state.accounts.length === 0}><span className="quick-action-icon"><Plus size={19}/></span><span>Novo lançamento</span></button>
        <button type="button" onClick={()=>onNavigate('movements')}><span className="quick-action-icon"><ArrowLeftRight size={19}/></span><span>Ver movimentações</span></button>
        <button type="button" onClick={()=>onNavigate('accounts')}><span className="quick-action-icon"><WalletCards size={19}/></span><span>Minhas contas</span></button>
        <NexoTasksLink placement="quickAction" />
      </div>
      <section className="flow-section dashboard-realized" aria-labelledby="flow-title">
        <div className="section-heading">
          <div><p className="section-kicker">{periodLabel(period)}</p><h2 id="flow-title">Resultado realizado</h2></div>
          <div className="dashboard-period-control">{state.accounts.length>0?<button type="button" className="button button--secondary month-report-open" onClick={()=>setMonthlyReport(true)}>Relatório do mês</button>:null}{state.accounts.length>0?<button type="button" className="button button--secondary month-report-open" onClick={()=>setEditingSplit(true)}>Dividir o dinheiro</button>:null}<SmartPeriodPicker today={today} label="Período do resultado" value={period} onChange={setPeriod}/></div>
        </div>
        <div className="flow-band">
          <div><span>Entradas realizadas</span><strong className="positive">{formatBRL(cash.incomeCents)}</strong></div>
          <div><span>Saídas realizadas</span><strong className="negative">{formatBRL(cash.expenseCents)}</strong></div>
          <div><span>Resultado realizado</span><strong className={cash.resultCents < 0n ? 'negative' : cash.resultCents > 0n ? 'positive' : undefined}><AnimatedMetric value={cash.resultCents}/></strong></div>
        </div>
        {refundCents>0n?<div className="forecast-grid"><div><span>Estornos bancários confirmados</span><strong>{formatBRL(refundCents)}</strong></div><div><span>Entradas sem estornos</span><strong>{formatBRL(cash.incomeCents-refundCents)}</strong></div><div><span>Saídas líquidas de estornos</span><strong>{formatBRL(cash.expenseCents-refundCents)}</strong></div></div>:null}
        <p className="form-note">Entradas e saídas acima são fluxos brutos. Somente liquidações efetivas entram nestes três indicadores. Previsões, obrigações e regras recorrentes ficam separados abaixo.</p>
      </section>

      <div className="dashboard-balances-heading section-heading"><h2>Resumo dos saldos</h2></div>
      <section className="money-summary" aria-label="Resumo dos saldos">
        <MoneyStat label="Saldo bancário conciliado" value={bankComplete ? formatBRL(bankBalance) : 'A conciliar'} />
        <MoneyStat label="Dinheiro físico" value={cashComplete ? formatBRL(physicalCash) : 'A conciliar'} />
        <MoneyStat label="Bilhete Único" value={transportComplete ? formatBRL(transportBalance) : 'A conciliar'} />
        <MoneyStat label="Valores reservados" value={reservedComplete ? formatBRL(reservedBalance) : 'A conciliar'} />
        <MoneyStat label="Saldo em investimentos" value={investments.length === 0 ? 'Nenhum cadastrado' : investments.every((account) => reconciled(account.id)) ? formatBRL(investmentTotal) : 'A conciliar'} />
        <MoneyStat label="Recebimentos a conciliar" value={receiptAccount === undefined ? '—' : reconciled(receiptAccount.id) ? formatBRL(balanceFor(receiptAccount.id)) : 'Concilie a conta'} />
        <MoneyStat label="Saldo livre" value={freeComplete ? formatBRL(available) : 'A conciliar'} />
        <MoneyStat label="Saldo total conciliado" value={allAccountsComplete ? formatBRL(totalReconciled) : 'A conciliar'} />
      </section>
      <p className="dashboard-data-note">{integration ? `Cópia local · ${state.outbox.length} operações aguardando conferência. Mantenha um backup atualizado.` : `Dados neste dispositivo · ${state.outbox.length} operações aguardando sincronização. Faça backup regularmente.`}</p>

      {intelligence}
      <ManagementSummary key={serverId+':'+userId} state={state} today={today} ownerId={userId} serverId={serverId} {...(budgetSync?{budgetSync}:{})} onPlanning={()=>onFinancialAction?onFinancialAction('planning'):onNavigate('movements')}/>
      <FinancialSearch key={userId+':'+serverId} ownerId={userId} serverId={serverId} state={state} today={today} period={period} onPeriod={setPeriod} onMovements={()=>onNavigate('movements')} onPlanning={()=>onFinancialAction?onFinancialAction('planning'):onNavigate('movements')}/>

      {uncategorized.length>0?<section className="flow-section dashboard-quality" aria-labelledby="data-quality-title"><div className="section-heading"><div><p className="section-kicker">Qualidade dos dados</p><h2 id="data-quality-title">Despesas sem categoria</h2></div><button className="text-button" onClick={()=>onReviewExpenses?onReviewExpenses():onNavigate('movements')}>Revisar movimentações</button></div><div className="dashboard-quality-count"><strong>{uncategorized.length}</strong><span>Despesas ativas sem classificação</span></div><p className="form-note">Classifique as despesas para que o orçamento represente todos os seus gastos. Nenhuma categoria foi atribuída automaticamente.</p></section>:null}
      {actions.length&&onFinancialAction?<details className="dashboard-alerts"><summary>Pendências financeiras · {actions.length}</summary><div className="nexos-task-list">{actions.map(action=><article key={action.id}><div><strong>{action.title} · {action.count}</strong><small>{action.description}</small></div><button type="button" className="button button--secondary" onClick={()=>onFinancialAction(action.destination)}>Conferir</button></article>)}</div></details>:null}
      <FinanceCharts key={userId} ownerId={userId} state={state} month={selectedMonth} />

      <section className="flow-section safe-spend dashboard-spending" aria-labelledby="safe-spend-title">
        <div className="section-heading"><div><p className="section-kicker">Até {formatFinancialDate(safe.through)} · posição de {formatFinancialDate(safe.asOf)}</p><h2 id="safe-spend-title">Quanto posso gastar?</h2></div></div>
        <div className="forecast-grid"><MoneyStat label="Disponível imediato conciliado" value={safe.complete?formatBRL(safe.availableCents):'A conciliar'}/><MoneyStat label="Compromissos em aberto" value={safe.committedCents}/><MoneyStat label="Cobertura de reservas vinculadas" value={safe.reservedCoverageCents}/><MoneyStat label="Estimativa segura para gastar" value={safe.safeCents===undefined?'A conciliar':formatBRL(safe.safeCents)}/></div>
        {safe.shortfallCents!==undefined&&safe.shortfallCents>0n?<p className="warning-copy">Insuficiência prevista: {formatBRL(safe.shortfallCents)}.</p>:null}
        <p className="form-note">Estimativa conservadora, não uma garantia: considera compromissos cadastrados até o fim do mês (incluindo atrasos registrados), sem receitas futuras, investimentos ou transporte. Reservas só cobrem despesas da própria conta. Concilie saldos e confira despesas não registradas.</p>
      </section>
      <section className="flow-section dashboard-forecast" aria-labelledby="forecast-title">
        <div className="section-heading"><div><p className="section-kicker">{periodLabel(period)}</p><h2 id="forecast-title">Previsões e compromissos</h2></div></div>
        <div className="forecast-grid">
          <MoneyStat label="Receitas previstas (caixa)" value={formatBRL(forecast.plannedIncomeCents)} />
          <MoneyStat label="Despesas previstas" value={formatBRL(forecast.plannedExpenseCents)} />
          <MoneyStat label="Obrigações pendentes" value={formatBRL(forecast.obligationCents)} />
          <MoneyStat label="Despesas recorrentes futuras" value={formatBRL(forecast.recurringExpenseCents)} />
          <MoneyStat label={grossLabel} value={grossForecast > 0n ? formatBRL(grossForecast) : '—'} />
          <MoneyStat label="Saldo projetado" value={projectedBalance === undefined ? (freeComplete ? 'Selecione o mês atual' : 'Concilie as contas') : formatBRL(projectedBalance)} />
        </div>
        {forecast.unplacedCount>0?<p className="form-note">{forecast.unplacedCount} previsão(ões) sem dia confirmado não foram atribuídas aos meses parciais.</p>:null}
        {grossForecast > 0n ? <p className="form-note">Valor bruto de referência/projeção; não é dinheiro recebido nem entra no saldo projetado. O primeiro pagamento proporcional e o valor líquido permanecem separados até confirmação.</p> : null}
        {proratedUnknown.map((item) => <p className="form-note" key={item.description}>Primeira ocorrência de {item.description}: competência {monthLabel(item.month + '-01')}; valor proporcional ainda não informado.</p>)}
        <div className="upcoming-obligations">
          <div className="section-heading"><h3>Obrigações próximas</h3><button className="text-button" onClick={() => onNavigate('movements')}>Ver movimentações</button></div>
          {obligations.length === 0 ? <CompactEmpty text="Nenhuma obrigação pendente neste horizonte." /> : obligations.map((item) => <div className="obligation-row" key={item.eventId}><span><strong>{item.description}</strong><small>{item.date === undefined ? `${monthLabel(`${item.month}-01`)} · vencimento não informado` : formatFinancialDate(item.date)}</small></span><b>{formatBRL(item.amountCents)}</b></div>)}
        </div>
      </section>

      <div className="dashboard-columns">
        <section aria-labelledby="accounts-title"><div className="section-heading"><h2 id="accounts-title">Contas</h2><button className="text-button" onClick={() => onNavigate('accounts')}>Ver todas</button></div>{!state.accounts.some(a=>isEntitySelectable(state.entityLifecycles??[],a.userId,'account',a.id)) ? <CompactEmpty text="Nenhuma conta ativa." /> : <div className="plain-list">{state.accounts.filter(a=>isEntitySelectable(state.entityLifecycles??[],a.userId,'account',a.id)).slice(0, 4).map((account) => <div className="account-row" key={account.id}><span className="account-icon"><WalletCards size={19} /></span><span><strong>{account.name}</strong><small>{availabilityLabels[account.availability]} · {reconciled(account.id) ? 'Saldo conciliado' : 'Saldo a conciliar'}</small></span><b>{accountBalanceLabel(state, account.id)}</b></div>)}</div>}</section>
        <section aria-labelledby="recent-title"><div className="section-heading"><h2 id="recent-title">Movimentações recentes</h2><button className="text-button" onClick={() => onNavigate('movements')}>Ver todas</button></div>{recent.length === 0 ? <CompactEmpty text="Nenhum lançamento realizado ou previsto." /> : <div className="plain-list">{recent.map((event) => <MovementRow event={event} state={state} key={event.id} />)}</div>}</section>
      </div>

    </div>
  );
}

interface MovementsProps {
  invoiceStatuses?:Record<string,{paid:bigint;names:string[];connected?:boolean}>;
  intelligence?:ReactNode;
  onInvoice?:(id:string)=>void;
  refundError?:string;
  onBankRefund?:(id:string)=>void;
  onUndoTransfer?:(id:string)=>void;
  onUnlinkInvoice?:((eventId:string)=>void)|undefined;onUseCategory?:((ids:string[],categoryId:string)=>void)|undefined;onUndoBill?:(id:string)=>void;
  onUnlinkRefund?:(id:string)=>void;
  onReclassify?:(ids:string[])=>void;
  classificationError?:string;
  classificationCount?:number;
  onExportClassification?:()=>void;
  onImportClassification?:(file:File)=>Promise<void>;
  integration?:boolean;
  today:string;
  state: LocalFinancialState;
  onAdd: () => void;
  onEdit: (event: FinancialEvent) => void;
  onReverse: (event: FinancialEvent) => void;
  initialReview?:boolean;
}

export function MovementsView({ onUndoBill,onUseCategory,onUnlinkInvoice, onUndoTransfer, state, today, onAdd, onEdit, onReverse, integration=false, initialReview=false,onReclassify,classificationError,classificationCount=0,onExportClassification,onImportClassification,refundError,onBankRefund,onUnlinkRefund,intelligence,onInvoice,invoiceStatuses={} }: MovementsProps) {
  const activeIds = useMemo(()=>activeEventIds(state),[state]);
  const refunds=useMemo(()=>confirmedBankRefunds(state),[state]);
  const [movementPeriod,setMovementPeriod]=useState<DatePeriod|null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');
  const deferredQuery=useDeferredValue(query);
  const pageSize=25;
  const [pagination,setPagination]=useState<{key:string;page:number}>({key:'',page:1});
  const [categoryFilter,setCategoryFilter]=useState(initialReview?'uncategorized':'all');
  const [accountFilter,setAccountFilter]=useState('all');
  const [reviewOpen,setReviewOpen]=useState(initialReview);
  const [groupFilter,setGroupFilter]=useState<string[]|undefined>();
  const phone=usePhone();
  const [month,setMonth]=useState(today.slice(0,7));
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [openId,setOpenId]=useState<string>();
  const hasFilters=movementPeriod!==null||statusFilter!=='all'||categoryFilter!=='all'||accountFilter!=='all'||query!==''||!!groupFilter;
  function clearFilters(){
    setMovementPeriod(null);setStatusFilter('all');setCategoryFilter('all');setAccountFilter('all');setQuery('');setGroupFilter(undefined);setPagination({key:'',page:1});setMonth(today.slice(0,7));
  }
  const queue=useMemo(()=>classificationQueue(state),[state]);
  const pendingCount=queue.reduce((sum,g)=>sum+g.items.length,0);
  const groups = useMemo(()=>groupMovementHistory(state.events),[state.events]);
  const categoryById=useMemo(()=>new Map(state.categories.map(c=>[c.id,c])),[state.categories]);
  const accountById=useMemo(()=>new Map(state.accounts.map(a=>[a.id,a])),[state.accounts]);
  const filterKey=JSON.stringify([movementPeriod,statusFilter,deferredQuery,categoryFilter,accountFilter,groupFilter]);
  const requestedPage=pagination.key===filterKey?pagination.page:1;
  const cancelledCount=groups.filter(g=>g.cancelled).length;
  const filteredGroups = useMemo(()=>groups.filter(({ current: event, history, cancelled }) => {
    if(accountFilter!=='all'&&event.accountId!==accountFilter&&event.transferAccountId!==accountFilter)return false;
    if(categoryFilter==='uncategorized'&&(cancelled||event.kind!=='expense'||event.categoryId||event.recurrenceJson||invoiceDescription(event.description)))return false;
    if(categoryFilter==='categorized'&&(cancelled||!event.categoryId))return false;
    if(categoryFilter.startsWith('category:')&&event.categoryId!==categoryFilter.slice(9))return false;
    if(groupFilter&&!groupFilter.includes(event.id))return false;
    if (!dateInPeriod(event.competenceDate,movementPeriod)) return false;
    const category = event.categoryId?categoryById.get(event.categoryId):undefined;
    const label = eventStatusLabel(event, category);
    if (statusFilter === 'all' && cancelled) return false;
    if (statusFilter === 'realized' && (event.status !== 'confirmed' || cancelled)) return false;
    if (statusFilter === 'pending' && (label !== 'Pendente' || cancelled)) return false;
    if (statusFilter === 'planned' && (label !== 'Previsto' || cancelled)) return false;
    if (statusFilter === 'recurring' && (!isRecurringTemplate(event) || cancelled)) return false;
    if (statusFilter === 'cancelled' && !cancelled) return false;
    if (statusFilter === 'superseded' && history.length === 0) return false;
    if (deferredQuery.trim()) {
      const account = event.accountId?accountById.get(event.accountId)?.name??'':'';
      const categoryName = category?.name ?? 'Sem categoria';
      const searchable = [event.description, account, categoryName,
        ...history.map(item => item.description)].join(' ');
      if (!normalizeSearch(searchable).includes(normalizeSearch(deferredQuery))) return false;
    }
    return true;
  }),[groups,accountFilter,categoryFilter,groupFilter,movementPeriod,statusFilter,deferredQuery,categoryById,accountById]);
  // Apply filters to the original bank records, then group matching rows before pagination.
  const groupsById = new Map(groups.map(group => [group.current.id, group]));
  const visibleGroups = new Map<string, {group: typeof groups[number]; credits: FinancialEvent[]}>();
  for (const group of filteredGroups) {
    const purchase = refunds.get(group.current.id);
    const parent = (purchase && groupsById.get(purchase.id)) || group;
    const entry = visibleGroups.get(parent.current.id) ?? {group: parent, credits: []};
    if (parent !== group) entry.credits.push(group.current);
    visibleGroups.set(parent.current.id, entry);
  }
  const visibleRows = [...visibleGroups.values()];
  /* no celular a lista é separada por dia, do mais novo para o mais antigo */
  if(phone)visibleRows.sort((a,b)=>b.group.current.competenceDate.localeCompare(a.group.current.competenceDate));
  const refundedCentsByPurchase = new Map<string, bigint>();
  for (const [refundId, purchase] of refunds) {
    const credit = groupsById.get(refundId)?.current;
    if (credit) refundedCentsByPurchase.set(purchase.id, (refundedCentsByPurchase.get(purchase.id) ?? 0n) + credit.amountCents);
  }
  const totalPages=Math.max(1,Math.ceil(visibleRows.length/pageSize));
  const currentPage=Math.min(requestedPage,totalPages),pageStart=(currentPage-1)*pageSize;
  function goToPage(page:number){setPagination({key:filterKey,page});document.getElementById('movement-results')?.scrollIntoView({block:'start'});}
  const errors=<>{refundError?<p role="alert">{refundError}</p>:null}{classificationError?<p role="alert">{classificationError}</p>:null}</>;
  const localStatus=<div className="local-status"><span><ShieldCheck size={17} />{state.outbox.length} {state.outbox.length === 1 ? 'operação local pendente' : 'operações locais pendentes'}</span><small>{integration?'Confira o envio e eventuais conflitos no painel de sincronização.':'Sincronização remota ainda não disponível.'}</small></div>;
  const classificationBox=onReclassify?<details className="flow-section"><summary>Classificações locais · {classificationCount}</summary><p className="form-note">Alterações de categoria ficam neste navegador e não integram a cópia financeira principal. Exporte uma cópia própria antes de limpar dados ou trocar de dispositivo. A importação exige o mesmo perfil e os lançamentos originais, e recusa conflitos.</p><button type="button" className="button button--secondary" disabled={!classificationCount||!!classificationError} onClick={onExportClassification}>Exportar classificações</button><label>Importar cópia de classificações<input type="file" accept=".json,application/json" disabled={!!classificationError} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file&&onImportClassification)void onImportClassification(file);}}/></label></details>:null;
  const exportReview=()=>{const report=JSON.stringify({titulo:'Revisão de categorias — NEXO Bank',grupos:queue.map(g=>({descricao:g.description,quantidade:g.items.length,sugestao:g.suggestedCategoryId?state.categories.find(c=>c.id===g.suggestedCategoryId)?.name??null:null,divergente:g.ambiguous}))},null,2);const url=URL.createObjectURL(new Blob([report],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='nexo-revisao-financeira.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  const review=<section className="flow-section classification-review" aria-labelledby="classification-title">
        <div className="section-heading"><div><p className="section-kicker">Qualidade dos dados</p><h2 id="classification-title">Revisão de categorias</h2><p className="form-note">{pendingCount} despesas ativas sem categoria · {queue.length} grupos por descrição</p></div><button type="button" className="button button--secondary" aria-expanded={reviewOpen} onClick={()=>setReviewOpen(v=>!v)}>{reviewOpen?'Recolher fila':'Abrir fila de revisão'}</button></div>
        {reviewOpen?<><p className="form-note">Sugestões usam apenas descrições exatamente equivalentes e categorias unânimes em lançamentos realizados. Confira o destinatário antes de usar. Nenhuma categoria é aplicada automaticamente.</p>
        {queue.length===0?<p className="compact-empty">Nenhuma despesa ativa sem classificação.</p>:<div className="classification-list">{queue.map(group=><article key={group.key} className="classification-row"><div><strong>{group.description}</strong><small>{group.items.length} lançamento(s) · {formatBRL(group.totalCents)} em valores registrados (inclui previstos)</small><small>{group.suggestedCategoryId?'Sugestão: '+(state.categories.find(c=>c.id===group.suggestedCategoryId)?.name??'Categoria indisponível'):group.ambiguous?'Revisão necessária: categorias anteriores divergentes':'Sem sugestão confiável'}</small></div><button type="button" className="text-button" onClick={()=>{setGroupFilter(group.items.map(e=>e.id));setCategoryFilter('uncategorized');setAccountFilter('all');setStatusFilter('all');setMovementPeriod(null);setQuery('');}}>Conferir grupo</button>{onReclassify&&group.items.length<=200?<button type="button" className="text-button" onClick={()=>onReclassify(group.items.map(e=>e.id))}>Classificar grupo</button>:null}</article>)}</div>}
        <button type="button" className="button button--secondary" disabled={!queue.length} onClick={exportReview}>Exportar revisão para gestor financeiro</button><p className="form-note">A exportação contém descrições e sugestões, sem valores, contas ou identificadores bancários. Confira antes de compartilhar. Não há envio automático.</p><p className="form-note">Use Alterar categoria ou Classificar grupo para mudar somente a classificação local. Os registros financeiros originais e o histórico de caixa são preservados. Estas alterações ainda não sincronizam; use Exportar classificações para a cópia própria.</p></>:null}
      </section>;
  if(phone&&reviewOpen){
    const categorized=state.events.filter(e=>activeIds.has(e.id)&&e.kind==='expense'&&e.categoryId&&!e.recurrenceJson).length;
    const done=categorized+pendingCount?Math.round(categorized*100/(categorized+pendingCount)):100;
    const seeGroup=(ids:string[])=>{setGroupFilter(ids);setCategoryFilter('uncategorized');setAccountFilter('all');setStatusFilter('all');setMovementPeriod(null);setQuery('');setReviewOpen(false);requestAnimationFrame(()=>document.getElementById('movement-group')?.scrollIntoView({block:'start'}));};
    return <div className="nx-phone nx-review">
      <header className="nx-review-head"><button type="button" aria-label="Voltar aos gastos" onClick={()=>setReviewOpen(false)}><ArrowLeft size={24} aria-hidden="true"/></button><span><h2>Arrumar categorias</h2><p>{pendingCount===1?'Falta 1 gasto':'Faltam '+pendingCount+' gastos'} · {queue.length===1?'1 loja':queue.length+' lojas'}</p></span></header>
      <div className="nx-progress" role="progressbar" aria-label="Gastos com categoria" aria-valuemin={0} aria-valuemax={100} aria-valuenow={done}><i style={{width:done+'%'}}/></div>
      {queue.length===0?<p className="compact-empty">Nenhuma despesa ativa sem classificação.</p>:<div className="nx-review-list">{queue.map((group,index)=>{
        const name=merchantName(group.description),ids=group.items.map(e=>e.id),count=ids.length;
        const suggested=state.categories.find(c=>c.id===group.suggestedCategoryId);
        return <article key={group.key} className="nx-group">
          <div className="nx-group-top"><i aria-hidden="true" data-tone={index%4}>{name.charAt(0).toUpperCase()}</i>
            <span><b>{name}</b><small>{[count===1?'1 vez':count+' vezes',shortMethod(group.description),group.ambiguous?'categorias anteriores diferentes':''].filter(Boolean).join(' · ')}</small></span>
            <strong>{formatBRL(group.totalCents)}</strong></div>
          <div className="nx-group-actions">
            {suggested&&count<=200&&onUseCategory?<button type="button" className="is-main" onClick={()=>onUseCategory(ids,suggested.id)}>Usar {suggested.name}</button>:onReclassify&&count<=200?<button type="button" className="is-main" onClick={()=>onReclassify(ids)}>Escolher categoria</button>:null}
            <button type="button" onClick={()=>seeGroup(ids)}>{count===1?'Ver':'Ver os '+count}</button>
          </div>
          {suggested&&count<=200&&onUseCategory&&onReclassify?<button type="button" className="nx-group-other" onClick={()=>onReclassify(ids)}>Outra categoria</button>:null}
        </article>;})}</div>}
      <button type="button" className="button button--secondary" disabled={!queue.length} onClick={exportReview}>Exportar revisão para gestor financeiro</button>
      <p className="form-note">A exportação leva só descrições e sugestões, sem valores nem contas. Nada é enviado sozinho.</p>
    </div>;
  }
  const search=<label className="movement-search">
          <span className="sr-only">Buscar</span>
          <span className="movement-search-field"><Search size={19} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={phone?'Buscar gasto':'Descrição, conta ou categoria...'} /></span>
        </label>;
  const controls=<div className="movement-filter-controls">
        <SmartPeriodPicker today={today} label="Período das movimentações" value={movementPeriod} onChange={setMovementPeriod} onAll={()=>setMovementPeriod(null)}/>
        <label>Status<NexoSelect variant="filter" aria-label="Status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Ativos (padrão)</option><option value="history-all">Todos, inclusive cancelados</option><option value="realized">Realizados</option><option value="pending">Obrigações pendentes</option><option value="planned">Previstos</option><option value="recurring">Regras recorrentes</option><option value="cancelled">Cancelados</option><option value="superseded">Versões substituídas</option></NexoSelect></label>
        <label>Categoria<NexoSelect variant="category" aria-label="Filtrar por categoria" value={categoryFilter} onChange={e=>{setCategoryFilter(e.target.value);setGroupFilter(undefined);}}><option value="all">Todas</option><option value="uncategorized">Despesas sem categoria</option><option value="categorized">Classificados</option>{state.categories.map(c=><option data-nexo-kind={c.kind} key={c.id} value={'category:'+c.id}>{c.name}</option>)}</NexoSelect></label>
        <label>Conta<NexoSelect variant="account" aria-label="Filtrar por conta" value={accountFilter} onChange={e=>setAccountFilter(e.target.value)}><option value="all">Todas</option>{state.accounts.map(a=><option data-nexo-kind={a.kind} key={a.id} value={a.id}>{a.name}</option>)}</NexoSelect></label>
          <button type="button" className="button button--secondary movement-filter-clear" disabled={!hasFilters} onClick={clearFilters} aria-label="Limpar filtros"><RotateCcw size={16} aria-hidden="true" />Limpar</button>
        </div>;
  const cancelledNotice=statusFilter==='all'&&cancelledCount>0?<div className="section-heading"><p className="form-note">{cancelledCount} lançamento(s) estornado(s) ou cancelado(s) oculto(s). O histórico permanece preservado.</p><button type="button" className="button button--secondary" onClick={()=>{clearFilters();setStatusFilter('cancelled');}}>Ver estornados e cancelados</button></div>:null;
  const groupNotice=groupFilter?<p id="movement-group" className="form-note">Grupo em revisão · <button className="text-button" onClick={()=>setGroupFilter(undefined)}>Ver todas as despesas sem categoria</button></p>:null;
  const emptyState=groups.length === 0 ? <EmptyPanel icon={<ArrowLeftRight />} title="Ainda não há movimentações" description="Crie uma conta e registre sua primeira receita, despesa ou transferência." action="Novo lançamento" onAction={onAdd} disabled={state.accounts.length === 0} /> : filteredGroups.length === 0 ? <CompactEmpty text="Nenhuma movimentação corresponde aos filtros selecionados." />:null;
  const pageRows=visibleRows.slice(pageStart,pageStart+pageSize);
  const counter=<p id="movement-results" className={'form-note'+(totalPages>1?' is-paged':'')} aria-live="polite">{query!==deferredQuery?'Atualizando resultados…':'Exibindo '+(pageStart+1)+'–'+Math.min(pageStart+pageSize,visibleRows.length)+' de '+visibleRows.length+' movimentações'}</p>;
  const paging=totalPages>1?<nav className="section-heading" aria-label="Paginação das movimentações"><button type="button" className="button button--secondary" disabled={currentPage===1} onClick={()=>goToPage(currentPage-1)}>Anterior</button><span className="form-note">Página {currentPage} de {totalPages}</span><button type="button" className="button button--secondary" disabled={currentPage===totalPages} onClick={()=>goToPage(currentPage+1)}>Próxima</button></nav>:null;
  /* a lista vai do mais novo ao mais antigo: sem lançamento no dia, para no anterior mais próximo */
  function goToDay(date:string){
    const index=visibleRows.findIndex(row=>row.group.current.competenceDate<=date);
    if(index<0)return;
    const target=visibleRows[index]!.group.current.competenceDate;
    setPagination({key:filterKey,page:Math.floor(index/pageSize)+1});
    requestAnimationFrame(()=>requestAnimationFrame(()=>(document.querySelector('.nx-day[data-date="'+target+'"]')??document.getElementById('movement-results'))?.scrollIntoView({block:'start',behavior:'smooth'})));
  }
  const article=({group:{current:event,history,cancelled},credits}:typeof visibleRows[number])=><MovementHistoryArticle
            key={event.id}
            event={event}
            history={history}
            cancelled={cancelled}
            editable={!cancelled && activeIds.has(event.id) && event.status !== 'cancelled' && event.kind !== 'adjustment' && event.reversesEventId === undefined}
            state={state}
            onEdit={onEdit}
            onReverse={onReverse}
            refundCredits={credits} returnedCents={refundedCentsByPurchase.get(event.id) ?? 0n} {...(onBankRefund?{onBankRefund}:{})} {...(onUnlinkRefund?{onUnlinkRefund}:{})} {...(onUndoTransfer?{onUndoTransfer}:{})} {...(onUndoBill?{onUndoBill}:{})}
            {...(onReclassify?{onReclassify}:{})} {...(onInvoice?{onInvoice}:{})} invoiceStatus={invoiceStatuses[event.id]} {...(onUnlinkInvoice?{onUnlinkInvoice}:{})}
          />;
  if(phone){
    const months=[...new Set([today.slice(0,7),...groups.map(g=>g.current.competenceDate.slice(0,7))])].sort().reverse();
    const monthName=(value:string)=>new Intl.DateTimeFormat('pt-BR',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'-01T12:00:00Z'));
    const spentOn=(date:string)=>visibleRows.reduce((sum,{group:{current:e,cancelled}})=>e.competenceDate===date&&e.kind==='expense'&&e.status==='confirmed'&&!cancelled?sum+e.amountCents-(refundedCentsByPurchase.get(e.id)??0n):sum,0n);
    const open=openId?visibleRows.find(row=>row.group.current.id===openId):undefined;
    return <div className="page-content nx-phone">
      <h1 className="sr-only">Movimentações</h1>
      <MonthHero state={state} month={month} today={today} onPickDay={goToDay} picker={<NexoSelect aria-label="Mês do resumo" value={month} onChange={e=>{const value=e.target.value;setMonth(value);setMovementPeriod(financialMonthPeriod(value+'-01'));}}>{months.map(value=><option key={value} value={value}>{monthName(value)}</option>)}</NexoSelect>}/>
      {errors}
      <div className="nx-find">{search}<button type="button" className="button button--secondary" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(v=>!v)}><SlidersHorizontal size={18} aria-hidden="true"/>Filtros</button></div>
      {filtersOpen?<section className="movement-filters movement-filters--premium nx-reveal" aria-label="Filtros">{controls}</section>:hasFilters?<button type="button" className="text-button" onClick={clearFilters}>Limpar filtros</button>:null}
      {pendingCount||reviewOpen?<button type="button" className="nx-notice" aria-expanded={reviewOpen} onClick={()=>setReviewOpen(v=>!v)}><span><CategoryActionIcon size={20} aria-hidden="true"/><b>{pendingCount} {pendingCount===1?'gasto':'gastos'} sem categoria</b></span><b>{reviewOpen?'Fechar':'Arrumar'}</b></button>:null}
      {groupNotice}
      {emptyState??<>{counter}{pageRows.map((row,index)=>{
        const {current:event,cancelled}=row.group,date=event.competenceDate,look=movementLook(state,event);
        const newDay=index===0||pageRows[index-1]!.group.current.competenceDate!==date;
        const returned=refundedCentsByPurchase.get(event.id)??0n;
        const status=returned>0n?(returned===event.amountCents?'Estornada':'Estornada em parte'):eventStatusLabel(event,state.categories.find(c=>c.id===event.categoryId));
        const spent=newDay?spentOn(date):0n;
        return <Fragment key={event.id}>
          {newDay?<h2 className="nx-day" data-date={date}><span>{date===today?'Hoje · ':''}{formatFinancialDate(date)}</span>{spent>0n?<span>− {formatBRL(spent)}</span>:null}</h2>:null}
          <PhoneRow id={event.id} icon={look.icon} color={look.color} title={event.source==='opening_balance'?'Saldo inicial':merchantName(event.description)}
              subtitle={[event.source==='opening_balance'?accountById.get(event.accountId??'')?.name??look.label:look.label,
              paymentMethod(event.description),
              event.ownTransfer||event.fixedBill?eventLabel(event):'',status==='Realizado'?'':status,
              invoiceStatuses[event.id]&&returned===0n?'Fatura vinculada':'',
              returned===0n&&!cancelled&&!event.ownTransfer&&looksLikeBankRefund(event)?'Possível estorno':''].filter(part=>part&&part!==merchantName(event.description)).join(' · ')} value={(eventAmountSign(event)+' '+formatBRL(event.amountCents)).trim()} income={event.kind==='income'} onClick={()=>setOpenId(event.id)}/>
        </Fragment>;
      })}{paging}</>}
      {cancelledNotice}
      {intelligence}
      {classificationBox}
      {localStatus}
      {open?<Sheet title="Detalhes" onClose={()=>setOpenId(undefined)}>{(()=>{
        const {group:{current:event,history,cancelled},credits}=open,close=()=>setOpenId(undefined);
        const after=<T,>(action:((value:T)=>void)|undefined)=>action&&((value:T)=>{close();action(value);});
        return <MovementDetail key={event.id} state={state} event={event} history={history} cancelled={cancelled}
          editable={!cancelled&&activeIds.has(event.id)&&event.status!=='cancelled'&&event.kind!=='adjustment'&&event.reversesEventId===undefined}
          refundCredits={credits} returnedCents={refundedCentsByPurchase.get(event.id)??0n} invoiceStatus={invoiceStatuses[event.id]}
          onSimilar={()=>{close();clearFilters();setQuery(merchantName(event.description));}}
          onEdit={after(onEdit)!} onReverse={after(onReverse)!} onReclassify={after(onReclassify)} onBankRefund={after(onBankRefund)} onUnlinkRefund={after(onUnlinkRefund)}
          onUnlinkInvoice={after(onUnlinkInvoice)} onUndoTransfer={after(onUndoTransfer)} onUndoBill={after(onUndoBill)} onInvoice={after(onInvoice)}/>;
      })()}</Sheet>:null}
    </div>;
  }
  return (
    <div className="page-content">
      <PageHeading title="Movimentações" subtitle="Lançamentos atuais, com correções e estornos preservados dentro de cada histórico." action={<button className="button button--primary" onClick={onAdd} disabled={state.accounts.length === 0}><Plus size={18} />Novo lançamento</button>} />
      {intelligence}
      {localStatus}
      {errors}{classificationBox}{review}
      <section className="movement-filters movement-filters--premium" aria-labelledby="movement-filters-title">
        <header className="movement-filter-header">
          <h2 id="movement-filters-title">Encontrar movimentações</h2>
          <p>Pesquise e refine seus lançamentos financeiros.</p>
        </header>
        {search}
        {controls}
      </section>
      {cancelledNotice}
      {groupNotice}
      {emptyState??<>{counter}<div className="history-list">{pageRows.map(row=>article(row))}</div>{paging}</>}
    </div>
  );
}

function MovementHistoryArticle({
  onUndoBill, onUndoTransfer, event, history, cancelled, editable, state, onEdit, onReverse,onReclassify,refundCredits,returnedCents,onBankRefund,onUnlinkRefund,onInvoice,onUnlinkInvoice,invoiceStatus,
}: {
  event: FinancialEvent;
  history: FinancialEvent[];
  cancelled: boolean;
  editable: boolean;
  state: LocalFinancialState;
  onEdit: (event: FinancialEvent) => void;
  onReverse: (event: FinancialEvent) => void;
  onReclassify?:(ids:string[])=>void;
  refundCredits: FinancialEvent[];
  returnedCents: bigint;
  onBankRefund?:(id:string)=>void;
  onUndoTransfer?:(id:string)=>void;
  onUndoBill?:(id:string)=>void;
  onUnlinkRefund?:(id:string)=>void;
  onInvoice?:(id:string)=>void;
  invoiceStatus?:{paid:bigint;names:string[];connected?:boolean}|undefined;
  onUnlinkInvoice?:(eventId:string)=>void;
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyId = `movement-history-${event.id}`;
  return <article data-nexo-record={event.id} className={`history-row${cancelled ? ' history-row--superseded' : ''}`}>
    <MovementRow event={event} state={state} detailed hideStatus={returnedCents > 0n} historyControl={history.length > 0 ? (
      <button
        type="button"
        className="movement-history-toggle"
        data-tooltip={`Histórico de alterações (${history.length})`}
        aria-label={`Histórico de alterações de ${event.description} (${history.length})`}
        aria-expanded={historyOpen}
        aria-controls={historyId}
        onClick={() => setHistoryOpen(open => !open)}
      ><History size={17} aria-hidden="true" /></button>
    ) : undefined} />
    <div className="nexo-movement-side">
    {invoiceStatus&&returnedCents===0n?<span className="nexo-movement-state"><InvoiceActionIcon size={16}/><span>{invoiceStatus.paid>=event.amountCents?'Pagamento de fatura vinculado':'Pagamento parcialmente vinculado'}<small>{formatBRL(invoiceStatus.paid)} · {invoiceStatus.names.join(', ')}</small></span></span>:null}
    {returnedCents>0n?<span className="nexo-movement-state"><ConfirmedActionIcon size={15}/><span>{returnedCents === event.amountCents ? 'Estornada integralmente' : 'Estornada parcialmente'}<small>Impacto líquido da compra · {formatBRL(event.amountCents-returnedCents)}</small></span></span>:editable&&looksLikeBankRefund(event)?<span className="nexo-movement-state"><RefundActionIcon size={15}/><span>Possível estorno<small>Confirme a compra original</small></span></span>:null}
    <div className="history-actions">
      {event.fixedBill&&onUndoBill?<button className="text-button nexo-undo-bill" onClick={()=>onUndoBill(event.id)}>Não é essa conta</button>:null}
      {invoiceStatus?.connected&&onUnlinkInvoice?<button className="text-button" onClick={()=>onUnlinkInvoice(event.id)}>Desfazer vínculo da fatura</button>:null}
      {event.ownTransfer?(onUndoTransfer?<button className="text-button" onClick={()=>onUndoTransfer(event.id)}>Não é transferência</button>:null):returnedCents>0n?null:editable&&looksLikeBankRefund(event)&&onBankRefund?<button className="text-button" onClick={()=>onBankRefund(event.id)}><LinkActionIcon size={16}/>Vincular estorno</button>:editable&&event.kind==='expense'&&!invoiceStatus?.connected&&invoiceDescription(event.description)&&onInvoice?<button className="text-button" onClick={()=>onInvoice(event.id)}><InvoiceActionIcon size={17}/>{invoiceStatus?'Conferir fatura':'Vincular fatura'}</button>:editable ? <>{onReclassify&&canReclassify(event)?<button className={'text-button nexo-movement-action'+(event.categoryId?' nexo-action-quiet':'')} aria-label="Alterar categoria" title="Alterar categoria" onClick={()=>onReclassify([event.id])}><CategoryActionIcon size={17}/>{!event.categoryId?<span>Alterar categoria</span>:null}</button>:null}<button className="text-button nexo-movement-action nexo-action-quiet" aria-label="Editar" title="Editar" onClick={() => onEdit(event)}><EditActionIcon size={17}/></button><button className="text-button text-button--danger nexo-movement-action nexo-action-quiet" aria-label="Estornar" title="Estornar" onClick={() => onReverse(event)}><RefundActionIcon size={17}/></button></> : <span>{cancelled ? 'Estornado ou cancelado · histórico preservado' : 'Lançamento preservado'}</span>}
    </div></div>
    {refundCredits.length > 0 ? <ul className="nexo-refund-credits" aria-label="Estornos bancários confirmados">
      {refundCredits.map(credit => <li key={credit.id}>
        <span><strong>{credit.description}</strong><small>{formatFinancialDate(credit.competenceDate)}</small></span>
        <strong className="positive">+{formatBRL(credit.amountCents)}</strong>
        {onUnlinkRefund ? <button type="button" className="text-button nexo-movement-action" aria-label={'Desvincular estorno: '+credit.description} onClick={() => onUnlinkRefund(credit.id)}><UnlinkActionIcon size={16}/></button> : null}
      </li>)}
    </ul> : null}
    {history.length > 0 ? <div id={historyId} className="movement-history" hidden={!historyOpen}>
      <ol>{history.map(previous => <li key={previous.id}>
        <span><strong>{previous.reversesEventId !== undefined ? 'Estorno técnico' : previous.status === 'cancelled' ? 'Cancelamento' : 'Versão anterior'}</strong> · {previous.description}</span>
        <span>{eventAmountSign(previous)}{formatBRL(previous.amountCents)} · {formatFinancialDate(previous.competenceDate)}</span>
      </li>)}</ol>
    </div> : null}
  </article>;
}

export function AccountsView({state,onAdd,onReconcile,onTransfer,onEdit,onDelete,onRestore,canManage=true,integration=false,investmentsOnly=false,today,ownerId,serverId,assetSync,planningCloud,importPanel,removedRows=[],removalError,onRemoveArchived,onUndoRemoval}:{
  removedRows?:RemovedAccount[];removalError?:string;onRemoveArchived?:(ids:string[])=>void;onUndoRemoval?:()=>void;
  importPanel?:ReactNode;investmentsOnly?:boolean;today?:string;ownerId?:string;serverId?:string;assetSync?:AuxiliarySnapshotSyncView;planningCloud?:PlanningCloudPort;state:LocalFinancialState;onAdd:()=>void;onReconcile:(account:LocalFinancialState['accounts'][number])=>void;onTransfer:()=>void;
  onEdit?:(account:LocalFinancialState['accounts'][number])=>void;onDelete?:(account:LocalFinancialState['accounts'][number])=>void;
  onRestore?:(account:LocalFinancialState['accounts'][number])=>void;canManage?:boolean;integration?:boolean;
}) {
  const [showArchived,setShowArchived]=useState(false);
  const [investmentTab,setInvestmentTab]=useState<'portfolio'|'planning'>('portfolio');
  const baseAccounts=investmentsOnly?state.accounts.filter(account=>account.kind==='investment'):state.accounts;
  const allAccounts=baseAccounts.filter(a=>!isRemovedAccount(state,a.userId,a.id,removedRows));
  const archivedAccounts=allAccounts.filter(a=>!isEntitySelectable(state.entityLifecycles??[],a.userId,'account',a.id));
  const archivedCount=archivedAccounts.length;
  const removedCount=baseAccounts.length-allAccounts.length;
  const accounts=allAccounts.filter(a=>showArchived||isEntitySelectable(state.entityLifecycles??[],a.userId,'account',a.id));
  const viewContent=useRef<HTMLDivElement>(null);
  useTabSlide(()=>viewContent.current,investmentTab==='planning'?1:0);
  const small=usePhone();
  const phone=small&&!investmentsOnly&&!!today;
  const phoneInvest=small&&investmentsOnly&&!!today;
  const [availability,setAvailability]=useState<'free'|'reserved'|'restricted'>('free');
  const [openId,setOpenId]=useState<string>();
  const phoneList=useRef<HTMLDivElement>(null);
  const segments=([{id:'free',label:'Disponível',Icon:WalletCards},{id:'reserved',label:'Guardado',Icon:PiggyBank},{id:'restricted',label:'Restrito',Icon:ShieldCheck}] as const).filter(t=>t.id!=='restricted'||allAccounts.some(a=>a.availability==='restricted'));
  useTabSlide(()=>phoneList.current,segments.findIndex(t=>t.id===availability));
  const card=(account:LocalFinancialState['accounts'][number],close?:()=>void)=>{
      const archived=!isEntitySelectable(state.entityLifecycles??[],account.userId,'account',account.id);
      const opening=getAccountReconciliation(state,account.id),confirmed=opening?.certainty==='confirmed',estimated=opening?.certainty==='estimated',openingAmount=opening?.balanceCents??0n;
      return <article data-nexo-record={account.id} className={'account-card'+(archived?' account-card--archived':'')} key={account.id}>
        <div className="account-card__top"><span className="account-icon"><WalletCards size={20}/></span>{archived?<span className="availability availability--restricted">Arquivada</span>:<span className={`availability availability--${account.availability}`}>{availabilityLabels[account.availability]}</span>}</div>
        <h2>{account.name}</h2><p>{accountKindLabels[account.kind]}</p>
        <strong>{confirmed?<AnimatedMetric value={calculateAccountBalance(state,account.id)}/>:estimated?`Estimado: ${formatBRL(openingAmount)}`:'A conciliar'}</strong>
        <p>{confirmed?`Saldo confirmado em ${formatFinancialDate(opening?.referenceDate??'0001-01-01')}`:estimated?'Saldo informado como estimativa':'Saldo inicial ainda não informado'}</p>
        {!archived&&!confirmed?<button className="text-button" onClick={()=>{close?.();onReconcile(account);}}>{estimated?'Confirmar saldo':'Conciliar saldo'}</button>:null}
        <div className="entity-card-actions">
          <button type="button" className="entity-action" disabled={!canManage||archived} title={archived?'Reative a conta para editar':'Editar conta'} onClick={()=>{close?.();onEdit?.(account);}}><Pencil size={15}/>Editar</button>
          {archived?<><button type="button" className="entity-action" disabled={!canManage} onClick={()=>{close?.();onRestore?.(account);}}><RefreshCcw size={15}/>Reativar</button>{onRemoveArchived?<button type="button" className="entity-action entity-action--danger" disabled={!!removalError} onClick={()=>{close?.();onRemoveArchived([account.id]);}}><Trash2 size={15}/>Excluir da lista</button>:null}</>
            :<button type="button" className="entity-action entity-action--danger" disabled={!canManage} title={integration?'Arquivar conta e preservar histórico':'Excluir conta sem lançamentos'} onClick={()=>{close?.();onDelete?.(account);}}><Trash2 size={15}/>{integration?'Arquivar':'Excluir'}</button>}
        </div>
      </article>;
  };
  const extras=<>    {importPanel}
    {removalError?<p role="alert" className="form-error">{removalError}</p>:null}
    {removedCount>0&&onUndoRemoval?<details className="flow-section"><summary>{removedCount} conta(s) excluída(s) da lista neste dispositivo</summary><p className="form-note">Histórico preservado. As contas continuam arquivadas na nuvem; esta preferência não sincroniza.</p><button type="button" className="button button--secondary" disabled={!!removalError} onClick={()=>{if(window.confirm('Voltar a mostrar todas as contas excluídas da lista neste dispositivo, sem reativá-las?'))onUndoRemoval();}}>Restaurar lista de arquivadas</button></details>:null}
  </>;
  const archive=archivedCount>0?<div className="nexo-archive-toolbar"><p className="form-note">Contas arquivadas preservam o histórico financeiro.</p><div className="nexo-archive-actions"><button type="button" className="button button--secondary" aria-pressed={showArchived} onClick={()=>setShowArchived(x=>!x)}>{showArchived?'Ocultar arquivadas':'Mostrar arquivadas ('+archivedCount+')'}</button>{showArchived&&onRemoveArchived?<button type="button" className="button button--danger" disabled={!!removalError} onClick={()=>onRemoveArchived(archivedAccounts.map(a=>a.id))}>Excluir arquivadas da lista</button>:null}</div></div>:null;
  if(phone){
    const {free,reserved}=homeBalances(state,today!);
    const shown=accounts.filter(a=>a.availability===availability);
    const open=openId?accounts.find(a=>a.id===openId):undefined;
    const part=(cents:bigint|undefined)=>cents!==undefined&&cents>0n?cents:0n;
    const total=part(free.cents)+part(reserved.cents);
    const canTransfer=state.accounts.filter(row=>isEntitySelectable(state.entityLifecycles??[],row.userId,'account',row.id)).length>1;
    return <div className="page-content nx-phone">
      <h1 className="sr-only">Contas</h1>
      <section className="nx-hero" aria-label="Resumo das contas">
        <div className="nx-hero-top"><span>Você tem hoje</span></div>
        {free.count>0&&free.cents!==undefined?<strong><AnimatedMetric value={free.cents}/></strong>:<strong className="is-pending">{free.count?'Falta conferir o saldo':'Sem conta disponível'}</strong>}
        <p>Guardado <b>{reserved.cents===undefined?'Falta conferir':formatBRL(reserved.cents)}</b></p>
        {total>0n?<div className="nx-split" aria-hidden="true">{part(free.cents)>0n?<span style={{flexGrow:Number(part(free.cents)*1000n/total)}}/>:null}{part(reserved.cents)>0n?<span style={{flexGrow:Number(part(reserved.cents)*1000n/total),background:'var(--nexo-cat-transporte)'}}/>:null}</div>:null}
      </section>
      {accounts.length?<div className="nx-seg" role="tablist" aria-label="Tipos de saldo"><SegmentMark/>{segments.map(({id,label,Icon})=><button key={id} type="button" role="tab" aria-selected={availability===id} onClick={()=>setAvailability(id)}><Icon size={19} aria-hidden="true"/>{label}</button>)}</div>:null}
      <div className="nx-slide-host"><div ref={phoneList} className="nx-phone">
        {accounts.length===0?<p className="compact-empty">Crie sua primeira conta para acompanhar seu dinheiro.</p>
          :shown.length===0?<p className="compact-empty">{availability==='reserved'?'Nada guardado em conta separada ainda.':'Nenhuma conta aqui.'}</p>
          :shown.map(account=>{
            const archived=!isEntitySelectable(state.entityLifecycles??[],account.userId,'account',account.id);
            const opening=getAccountReconciliation(state,account.id);
            const note=archived?'Arquivada':opening?.certainty==='confirmed'?'Conferida em '+formatFinancialDate(opening.referenceDate):opening?.certainty==='estimated'?'Saldo estimado · falta conferir':'Falta conferir o saldo';
            return <PhoneRow key={account.id} id={account.id} icon={accountIcon(account.kind)} color={availability==='reserved'?'var(--nexo-cat-transporte)':'var(--accent)'} title={account.name} subtitle={note} value={accountBalanceLabel(state,account.id)} onClick={()=>setOpenId(account.id)}/>;
          })}
      </div></div>
      {canTransfer?<button type="button" className="button button--secondary nx-wide" onClick={onTransfer}><ArrowLeftRight size={18} aria-hidden="true"/>Transferir ou guardar</button>:null}
      <button type="button" className="button button--primary nx-wide" onClick={onAdd}><Plus size={18} aria-hidden="true"/>Nova conta</button>
      {archive}
      {extras}
      {open?<Sheet title={open.name} onClose={()=>setOpenId(undefined)}>{card(open,()=>setOpenId(undefined))}</Sheet>:null}
    </div>;
  }
  const opened=accounts.find(a=>a.id===openId);
  return <div className={"page-content"+(investmentsOnly?" nexo-investments-page":"")+(phoneInvest?" nx-phone-invest":"")}>
    {phoneInvest?<h1 className="sr-only">Investimentos</h1>:<PageHeading title={investmentsOnly?"Investimentos":"Contas"} subtitle={investmentsOnly?"Acompanhe sua carteira, planeje aportes e organize seus objetivos.":"Organize o dinheiro disponível, reservado e restrito."} action={<button className="button button--primary" onClick={onAdd}><Plus size={18}/>Nova conta</button>}/>}
    {investmentsOnly?<div className="planning-tabs planning-primary-tabs nexo-investment-tabs" role="tablist" aria-label="Áreas de investimentos" onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?'portfolio':e.key==='End'?'planning':investmentTab==='portfolio'?'planning':'portfolio';setInvestmentTab(next);document.getElementById('investment-tab-'+next)?.focus();}}}><TabMark/>{([{id:'portfolio',label:'Carteira',Icon:WalletCards},{id:'planning',label:'Planejamento de investimentos',Icon:Target}] as const).map(({id,label,Icon})=><button key={id} type="button" role="tab" id={'investment-tab-'+id} aria-selected={investmentTab===id} tabIndex={investmentTab===id?0:-1} aria-controls="investment-content" onClick={()=>setInvestmentTab(id)}><Icon size={19}/><span>{label}</span></button>)}</div>:null}
    <div {...(investmentsOnly?{id:'investment-content',role:'tabpanel','aria-labelledby':'investment-tab-'+investmentTab}:{})} ref={viewContent} className="nexo-view-content">
    {investmentsOnly&&investmentTab==='planning'&&ownerId&&today?<PersonalPlanning ownerId={ownerId} serverId={serverId??'local'} accounts={state.accounts} categories={state.categories} ledger={state} section="investments" {...(planningCloud?{cloud:planningCloud}:{})}/>:<>
    {extras}
    {investmentsOnly&&today?<InvestmentInsights state={state} today={today}/>:null}
    {investmentsOnly&&today&&ownerId?<AssetPositionsPanel key={'assets:'+ownerId+':'+(serverId??'local')} state={state} today={today} ownerId={ownerId} serverId={serverId??'local'} {...(assetSync?{sync:assetSync}:{})}/>:null}
    {archive}
    {accounts.length===0?<EmptyPanel icon={<WalletCards/>} title={investmentsOnly?"Sua carteira começa aqui":"Crie sua primeira conta"} description={investmentsOnly?"Crie uma conta de investimento para acompanhar aportes e posições.":"Informe apenas os dados que você deseja manter neste dispositivo."} action={investmentsOnly?"Criar conta de investimento":"Criar conta"} onAction={onAdd}/>:phoneInvest?<div className="nx-phone">{accounts.map(account=><PhoneRow key={account.id} id={account.id} icon={accountIcon(account.kind)} color="var(--accent)" title={account.name} subtitle="Conta de investimento" value={accountBalanceLabel(state,account.id)} onClick={()=>setOpenId(account.id)}/>)}</div>:<div className="account-grid">{accounts.map(account=>card(account))}</div>}
    {phoneInvest&&accounts.length?<button type="button" className="button button--secondary nx-wide" onClick={onAdd}><Plus size={18} aria-hidden="true"/>Nova conta</button>:null}
    {phoneInvest&&opened?<Sheet title={opened.name} onClose={()=>setOpenId(undefined)}>{card(opened,()=>setOpenId(undefined))}</Sheet>:null}
    {state.accounts.filter(row=>isEntitySelectable(state.entityLifecycles??[],row.userId,'account',row.id)).length>1?<button className="button button--secondary reserve-action" onClick={onTransfer}><ArrowLeftRight size={18}/>Transferir ou separar reserva</button>:null}
    </>}
    </div>
  </div>;
}

export function CategoriesView({state,onAdd,onEdit,onDelete,onRestore,canManage=true,integration=false,onImportLibrary,onReview,busy=false,removedRows=[],removalError,onRemoveArchived,onUndoRemoval}:{
  removedRows?:RemovedAccount[];removalError?:string;onRemoveArchived?:(ids:string[])=>void;onUndoRemoval?:()=>void;
  state:LocalFinancialState;onAdd:()=>void;onEdit?:(category:LocalFinancialState['categories'][number])=>void;
  onDelete?:(category:LocalFinancialState['categories'][number])=>void;onRestore?:(category:LocalFinancialState['categories'][number])=>void;
  canManage?:boolean;integration?:boolean;onImportLibrary?:(keys:string[])=>Promise<number>;onReview?:()=>void;busy?:boolean;
}) {
  const parents=new Map(state.categories.map(category=>[category.id,category.name]));
  const pending=classificationQueue(state).reduce((total,group)=>total+group.items.length,0);
  const [search,setSearch]=useState(''),[showArchived,setShowArchived]=useState(false);
  const listedCategories=state.categories.filter(c=>!isRemovedAccount(state,c.userId,c.id,removedRows,'category'));
  const archivedCategories=listedCategories.filter(c=>!isEntitySelectable(state.entityLifecycles??[],c.userId,'category',c.id));
  const archivedCount=archivedCategories.length;
  const removedCount=state.categories.length-listedCategories.length;
  const visibleCategories=listedCategories.filter(c=>showArchived||isEntitySelectable(state.entityLifecycles??[],c.userId,'category',c.id));
  const phone=usePhone();
  if(phone){
    const active=listedCategories.filter(c=>isEntitySelectable(state.entityLifecycles??[],c.userId,'category',c.id));
    const describe=(category:LocalFinancialState['categories'][number])=>(category.kind==='income'?'Receita':category.kind==='expense'?'Despesa':'Receita e despesa')+(category.parentId===undefined?'':' · dentro de '+(parents.get(category.parentId)??'categoria'));
    return <PhoneCategories categories={state.categories} active={active} archived={archivedCategories} pending={pending} describe={describe} canManage={canManage} integration={integration}
      removalError={removalError} removedCount={removedCount} onAdd={onAdd} onEdit={onEdit} onDelete={onDelete} onRestore={onRestore} onReview={onReview} onRemoveArchived={onRemoveArchived} onUndoRemoval={onUndoRemoval}
      library={onImportLibrary?<CategoryLibrary phone onImport={onImportLibrary} busy={busy} state={state}/>:undefined}/>;
  }
  return <div className="page-content categories-center">
    <PageHeading title="Categorias" subtitle="Organize receitas e despesas sem alterar o histórico financeiro." action={<button className="button button--primary" onClick={onAdd}><Plus size={18}/>Nova categoria</button>}/>
    <div className="forecast-grid category-summary"><MoneyStat label="Categorias ativas" value={String(state.categories.filter(c=>isEntitySelectable(state.entityLifecycles??[],c.userId,'category',c.id)).length)}/><MoneyStat label="Subcategorias" value={String(state.categories.filter(c=>c.parentId).length)}/><MoneyStat label="Despesas sem classificação" value={String(pending)}/></div>
    {onImportLibrary?<CategoryLibrary onImport={onImportLibrary} busy={busy} state={state}/>:null}
    {onReview?<section className="category-review-link"><div><h2>Revisão de movimentações</h2><p>Confira despesas sem categoria e sugestões baseadas no histórico.</p></div><button className="button button--secondary" type="button" onClick={onReview}>Abrir revisão</button></section>:null}
    {!canManage&&integration?<p className="form-note">Editar, arquivar e reativar exigem sessão online verificada, envio autorizado e servidor V4. Confira a Central de dados.</p>:null}
    {removalError?<p role="alert">{removalError}</p>:null}{removedCount>0&&onUndoRemoval?<details className="flow-section"><summary>{removedCount} categoria(s) excluída(s) da lista local</summary><button type="button" className="button button--secondary" onClick={()=>{if(window.confirm('Restaurar lista de categorias arquivadas sem reativá-las?'))onUndoRemoval();}}>Restaurar lista de arquivadas</button></details>:null}{archivedCount>0?<div className="nexo-archive-toolbar"><p className="form-note">O histórico das categorias será preservado.</p><div className="nexo-archive-actions"><button type="button" className="button button--secondary" aria-pressed={showArchived} onClick={()=>setShowArchived(x=>!x)}>{showArchived?'Ocultar arquivadas':'Mostrar arquivadas ('+archivedCount+')'}</button>{showArchived&&onRemoveArchived?<button type="button" className="button button--danger" disabled={!!removalError} onClick={()=>onRemoveArchived(archivedCategories.map(c=>c.id))}>Excluir arquivadas da lista</button>:null}</div></div>:null}
    {visibleCategories.length>0?<label className="category-search">Buscar categoria<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nome da categoria"/></label>:null}
    {visibleCategories.length===0?<EmptyPanel icon={<FolderOpen/>} title="Nenhuma categoria criada" description="Categorias são opcionais e ficam somente neste dispositivo." action="Criar categoria" onAction={onAdd}/>:<div className="category-list">{visibleCategories.filter(c=>!search.trim()||[c.name,parents.get(c.parentId??'')??''].join(' ').toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR'))).map(category=>{
      const archived=!isEntitySelectable(state.entityLifecycles??[],category.userId,'category',category.id);
      return <article data-nexo-record={category.id} key={category.id} className={archived?'category-row--archived':''}>
        <span className={`category-dot category-dot--${category.kind}`}/>
        <div><h2>{category.name}</h2><p>{category.kind==='income'?'Receita':category.kind==='expense'?'Despesa':'Receita e despesa'}{category.parentId===undefined?'':` · dentro de ${parents.get(category.parentId)??'categoria'}`}{archived?' · Arquivada':''}</p></div>
        <div className="entity-card-actions">
          <button type="button" className="entity-action" disabled={!canManage||archived} onClick={()=>onEdit?.(category)}><Pencil size={15}/>Editar</button>
          {archived?<><button type="button" className="entity-action" disabled={!canManage} onClick={()=>onRestore?.(category)}><RefreshCcw size={15}/>Reativar</button>{onRemoveArchived?<button type="button" className="entity-action entity-action--danger" disabled={!!removalError} onClick={()=>onRemoveArchived([category.id])}><Trash2 size={15}/>Excluir da lista</button>:null}</>
            :<button type="button" className="entity-action entity-action--danger" disabled={!canManage} onClick={()=>onDelete?.(category)}><Trash2 size={15}/>{integration?'Arquivar':'Excluir'}</button>}
        </div>
      </article>;
    })}</div>}
  </div>;
}

export function BackupView({ state, userId, today, readState, onRecover, busy, integration=false, testMode=false, exportJson, importJson, serverId, sessionManagement, factoryResetPanel, seedConfiguration, budgetSync, liabilitySync, accountImportPanel }: { accountImportPanel?:ReactNode; state: LocalFinancialState; userId: string; today: string; readState: () => Promise<LocalFinancialState>; onRecover: (json: string) => Promise<void>; busy: boolean; integration?:boolean; testMode?:boolean; exportJson?:()=>Promise<string>; importJson?:(json:string)=>Promise<number>; serverId?:string; sessionManagement?:ReactNode; factoryResetPanel?:ReactNode; seedConfiguration?:(raw:string)=>Promise<string>; budgetSync?:BudgetSyncView;liabilitySync?:LiabilitySyncView }) {
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState<string>();
  const phone=usePhone();
  async function financialBackupJson(){if(exportJson)return await exportJson();const saved=localStorage.getItem(pluggyMappingKey(userId,serverId));return serializeLocalBackup(await readState(),userId,new Date().toISOString(),saved?JSON.parse(saved):{});}
  async function downloadBackup() {
    setFailure(undefined);
    try {
      const json = await financialBackupJson();
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = exportJson?'atlas-backup-validado-'+today+'.json':backupFilename(today);
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice('Exportação solicitada. Confira o arquivo nos downloads e guarde uma cópia fora deste aparelho.');
    } catch (reason) {
      setFailure(reason instanceof Error ? reason.message : 'Não foi possível exportar. Tente novamente.');
    }
  }
  const feedback=<>{notice?<p role="status" className="backup-notice">{notice}</p>:null}{failure===undefined?null:<p className="form-error" role="alert">{failure}</p>}</>;
  return <div className="page-content data-center-content">
    <div className="data-center-stats" aria-label="Resumo da cópia">
      <MoneyStat label="Contas" value={String(state.accounts.length)}/>
      <MoneyStat label="Lançamentos" value={String(state.events.length)}/>
      <MoneyStat label={phone?'Esperando para enviar':'Pendências'} value={String(state.outbox.length)}/>
    </div>
    <p className="data-center-storage">Armazenamento: <strong>{testMode?'Teste isolado':integration?'Nuvem e dispositivo':'Neste dispositivo'}</strong></p>
    <section className="data-center-management" aria-labelledby="data-center-management-title">
      <div className="section-heading"><h2 id="data-center-management-title">Gerenciamento</h2></div>{accountImportPanel}
      {phone?null:feedback}
      <DataAction id="export" defaultOpen={new URLSearchParams(location.search).get('view')==='backup'} icon={<Download size={22}/>} title="Exportar backup" description="Guardar uma cópia dos dados">
        <p>Baixe um JSON com suas contas, lançamentos, histórico e dados de recuperação.</p>
        <p className="backup-private-note">O arquivo contém informações financeiras sem criptografia própria. Guarde-o em local privado.</p>
        <button className="button button--primary" onClick={downloadBackup}><Download size={18}/>Baixar backup</button>
        {phone?feedback:null}
        <CompleteBackupPanel key={'package:'+(serverId??'local')+':'+userId} ownerId={userId} serverId={serverId??'local'} today={today} finance={financialBackupJson} readState={readState} disabled={busy} {...(budgetSync?{budget:budgetSync.exportBackup}:{})}/>
        {budgetSync?<BudgetBackupPanel sync={budgetSync}/>:null}
        <LocalBudgetExport ownerId={userId} {...(serverId?{serverId}:{})} legacy={!!budgetSync}/>
        {liabilitySync?<LiabilitySyncPanel sync={liabilitySync}/>:null}
        <LiabilityBackupPanel key={'liability:'+(serverId??'local')+':'+userId} ownerId={userId} {...(serverId?{serverId}:{})}/>
        {integration&&serverId&&!testMode?<BankReconciliationBackupPanel key={'bank:'+serverId+':'+userId} ownerId={userId} serverId={serverId} readState={readState} disabled={busy}/>:null}
      </DataAction>
      <DataAction id="import" icon={<Upload size={22}/>} title="Importar backup" description="Recuperar registros com segurança">
        <p>Selecione o JSON para conferir o conteúdo e as opções de recuperação antes de aplicar qualquer alteração.</p>
        {testMode?<p>O ambiente de teste não aceita backups de outras bases. Exporte um pacote da própria base de teste para ensaiar gerações no menu Exportar backup.</p>:integration&&serverId?<UnifiedSyncBackupPanel userId={userId} serverId={serverId} onRecover={onRecover} {...(importJson?{onImport:importJson}:{})} disabled={busy}/>:<RecoveryPanel onRecover={onRecover} busy={busy}/>}
        <p className="form-note"><strong>Restauração completa ainda não disponível</strong>. A recuperação aceita somente destinos vazios ou idênticos; a importação acrescenta operações compatíveis sem substituir a base.</p>
      </DataAction>
      <DataAction id="test" icon={<FlaskConical size={22}/>} title="Ambiente de testes" description="Experimentar sem afetar seus dados reais">
        <p>{testMode?'Você está no ambiente de teste.':'Utilize uma base local independente. Seus dados reais não serão alterados.'}</p>
        <a className="button button--secondary" href={`${import.meta.env.BASE_URL}${testMode?'?cloud=1':'?test=1'}`}>{testMode?'Voltar ao NEXO Bank real':'Abrir modo de teste'}</a>
      </DataAction>
      <DataAction id="initialization" icon={<RefreshCcw size={22}/>} title="Configuração inicial" description="Carregar contas, categorias e planejamento sem recuperar o histórico"><CleanInitializationPanel disabled={busy} owner={userId} {...(seedConfiguration?{onApply:seedConfiguration}:{})}/></DataAction>
      {factoryResetPanel?<DataAction id="factory-reset" icon={<Trash2 size={22}/>} title="Restaurar padrão de fábrica" description="Backup protegido e solicitação de exclusão integral">{factoryResetPanel}</DataAction>:null}
      <DataAction id="session" icon={<ShieldCheck size={22}/>} title="Gerenciar sessão" description="Acesso e segurança">
        {sessionManagement??<p>Este ambiente usa armazenamento local. A autenticação remota não está ativa.</p>}
      </DataAction>
    </section>
  </div>;
}

function DataAction({id,icon,title,description,children,defaultOpen=false}:{id:string;icon:ReactNode;title:string;description:string;children:ReactNode;defaultOpen?:boolean}) {
  /* O formato é escolhido ao montar: girar ou redimensionar a tela não fecha o que está aberto. */
  const live=usePhone(),[phone]=useState(live),[sheet,setSheet]=useState(defaultOpen);
  const summary=<><span className="data-action-icon" aria-hidden="true">{icon}</span><span className="data-action-copy"><strong>{title}</strong><small>{description}</small></span><ChevronRight size={19} className="data-action-chevron" aria-hidden="true"/></>;
  /* No celular o conteúdo abre numa janela em vez de esticar a página. */
  if(phone)return <details className={'data-action data-action--'+id} open={sheet}>
    <summary onClick={event=>{event.preventDefault();setSheet(true);}}>{summary}</summary>
    {sheet?<Sheet title={title} onClose={()=>setSheet(false)}><div className="data-action-body">{children}</div></Sheet>:null}
  </details>;
  return <details className={'data-action data-action--'+id} open={defaultOpen||undefined}>
    <summary>{summary}</summary>
    <div className="data-action-body">{children}</div>
  </details>;
}

function PageHeading({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return <header className="page-heading"><div><h1>{title}</h1>{subtitle === undefined ? null : <p>{subtitle}</p>}</div>{action}</header>;
}

function MoneyStat({ label, value }: { label: string; value: bigint | string }) {
  return <div><span>{label}</span><strong><AnimatedMetric value={value}/></strong></div>;
}

function EmptyPanel({ icon, title, description, action, onAction, disabled = false }: { icon: React.ReactNode; title: string; description: string; action: string; onAction: () => void; disabled?: boolean }) {
  return <div className="empty-panel"><span>{icon}</span><h3>{title}</h3><p>{description}</p><button className="button button--primary" disabled={disabled} onClick={onAction}>{action}</button></div>;
}

function CompactEmpty({ text }: { text: string }) {
  return <div className="compact-empty">{text}</div>;
}

function MovementRow({ event, state, detailed = false, hideStatus = false, historyControl }: { event: FinancialEvent; state: LocalFinancialState; detailed?: boolean; hideStatus?: boolean; historyControl?: React.ReactNode }) {
  const account = state.accounts.find((item) => item.id === event.accountId);
  const category = state.categories.find((item) => item.id === event.categoryId);
  const refunds = hideStatus ? undefined : confirmedBankRefunds(state);
  const refund = refunds?.has(event.id);
  const creditIds = new Set([...(refunds ?? [])].filter(([, purchase]) => purchase.id === event.id).map(([id]) => id));
  const refunded = creditIds.size ? state.events.reduce((sum, credit) => creditIds.has(credit.id) ? sum + credit.amountCents : sum, 0n) : 0n;
  const status = refund ? 'Estorno confirmado' : refunded > 0n
    ? (refunded === event.amountCents ? 'Estornada integralmente' : 'Estornada parcialmente')
    : eventStatusLabel(event, category);
  const Icon = event.kind === 'income' ? ArrowDownLeft : event.kind === 'expense' ? ArrowUpRight : ArrowLeftRight;
  return <div data-nexo-record={detailed?undefined:event.id} className="movement-row"><span className={`movement-icon movement-icon--${event.kind}`}><Icon size={18} /></span><span className="movement-main"><span className="movement-name-line"><strong>{event.description}</strong>{historyControl}</span><small>{refund?'Estorno bancário':eventLabel(event)} · {account?.name ?? 'Conta'}{category === undefined ? (event.kind==='expense'?' · Sem categoria':'') : ` · ${category.name}`}{detailed ? ` · ${formatFinancialDate(event.competenceDate)}${event.dueDate === undefined || event.certainty !== 'confirmed' ? '' : ` · Vence ${formatFinancialDate(event.dueDate)}`}` : ''}</small></span><span className={`movement-amount movement-amount--${event.kind}`}>{eventAmountSign(event)}{formatBRL(event.amountCents)}</span>{hideStatus ? null : <span className={`status-text status-text--${event.status}`}>{status}</span>}</div>;
}

function accountBalanceLabel(state: LocalFinancialState, accountId: string): string {
  const opening = getAccountReconciliation(state, accountId);
  if (opening?.certainty === 'confirmed') return formatBRL(calculateAccountBalance(state, accountId));
  if (opening?.certainty === 'estimated') return 'Estimado: ' + formatBRL(opening.balanceCents);
  return 'A conciliar';
}

function monthLabel(today: string): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'America/Fortaleza' })
    .format(new Date(`${today}T12:00:00Z`));
}

export type { Page };

function PlanningSummarySection({forecast,obligations,gross,month,months,onMovements}:{forecast:ReturnType<typeof calculateFinancialForecast>;obligations:ReturnType<typeof calculateFinancialForecast>['items'];gross:bigint;month:string;months:number;onMovements:()=>void}){
  return <section className="flow-section" aria-labelledby="planning-summary-title">
      <div className="section-heading"><div><p className="section-kicker">{months} meses a partir de {monthLabel(month+'-01')}</p><h2 id="planning-summary-title">Previsões e compromissos</h2></div>
      </div>
      <div className="forecast-grid">
        <MoneyStat label="Receitas previstas (caixa)" value={forecast.plannedIncomeCents}/>
        <MoneyStat label="Despesas previstas" value={forecast.plannedExpenseCents}/>
        <MoneyStat label="Obrigações pendentes no caixa" value={forecast.obligationCents}/>
        <MoneyStat label="Despesas recorrentes futuras" value={forecast.recurringExpenseCents}/>
        <MoneyStat label={forecast.recurringGrossIncomeCents>0n?`Salário bruto previsto (${months} meses)`:'Salário bruto de referência'} value={gross>0n?formatBRL(gross):'—'}/>
        <MoneyStat label="Variação de caixa projetada" value={forecast.projectedCashChangeCents}/>
      </div>
      <p className="form-note">Previsão do livro-caixa, separada das recorrências manuais acima para evitar dupla contagem. Não representa saldo confirmado nem garantia de recebimento. Valores brutos de referência não entram no saldo projetado.</p>
      <div className="upcoming-obligations">
        <div className="section-heading"><h3>Obrigações no período</h3><button className="text-button" onClick={onMovements}>Ver movimentações</button></div>
        {obligations.length===0?<CompactEmpty text="Nenhuma obrigação pendente neste horizonte."/>:obligations.map((item,index)=><div className="obligation-row" key={item.eventId+'-'+index}><span><strong>{item.description}</strong><small>{item.date===undefined?monthLabel(item.month+'-01')+' · vencimento não informado':formatFinancialDate(item.date)}</small></span><b>{formatBRL(item.amountCents)}</b></div>)}
      </div>
    </section>;
}

/** Uses the dashboard's shared design primitives, date formatting and forecast engine. */
export type PlanningSection='overview'|'budget'|'goals'|'investments'|'cards'|'debt'|'recurrences'|'shared'|'forecast'|'rules'|'necessities'|'accounts';
export function PlanningView({state,today,onMovements,ownerId,serverId,budgetSync,liabilitySync,connectedCardsPanel,connectedDebtPanel,planningCloud,initialSection='overview',openBackup=false,onSection}:{onSection?:(section:PlanningSection)=>void;state:LocalFinancialState;today:string;onMovements:()=>void;ownerId:string;serverId?:string;budgetSync?:BudgetSyncView;liabilitySync?:LiabilitySyncView;connectedCardsPanel?:ReactNode;connectedDebtPanel?:ReactNode;planningCloud?:PlanningCloudPort;initialSection?:PlanningSection;openBackup?:boolean}) {
  const [month,setMonth]=useState(today.slice(0,7));
  const [months,setMonths]=useState(6);
  const groups=[
    {id:'overview',label:'Visão geral',Icon:LayoutDashboard,sections:[{id:'overview',label:'Resumo financeiro'}]},
    {id:'organization',label:'Organização',Icon:PieChart,sections:[{id:'budget',label:'Orçamentos'},{id:'goals',label:'Metas e reservas'},{id:'investments',label:'Investimentos'},{id:'rules',label:'Classificação'},{id:'necessities',label:'Necessidade das despesas'},{id:'accounts',label:'Preferências de conta'}]},
    {id:'commitments',label:'Compromissos',Icon:CalendarDays,sections:[{id:'recurrences',label:'Recorrências'},{id:'shared',label:'Despesas compartilhadas'},{id:'forecast',label:'Previsões e compromissos'}]},
    {id:'credit',label:'Crédito',Icon:CreditCard,sections:[{id:'cards',label:'Cartões'},{id:'debt',label:'Dívidas'}]},
  ] as const;
  const [tab,setTab]=useState<PlanningSection>(initialSection);
  useEffect(()=>{onSection?.(tab);},[tab,onSection]);
  const group=groups.find(g=>g.sections.some(s=>s.id===tab))??groups[0];
  const personalTab:PersonalPlanningTab|undefined=tab==='forecast'?'obligations':tab==='investments'||tab==='goals'||tab==='recurrences'||tab==='shared'||tab==='rules'||tab==='necessities'||tab==='accounts'?tab:undefined;
  const tabPanel=useRef<HTMLDivElement>(null);
  useTabSlide(()=>tabPanel.current,groups.flatMap(g=>g.sections.map(s=>s.id as PlanningSection)).indexOf(tab));
  function selectGroup(id:string){const next=groups.find(g=>g.id===id);if(next)setTab(next.sections[0].id);}
  const forecast=calculateFinancialForecast(state,month,months);
  const obligations=forecast.items.filter(item=>item.obligation);
  const gross=forecast.recurringGrossIncomeCents>0n?forecast.recurringGrossIncomeCents:forecast.grossIncomeReferenceCents;
  const phone=usePhone();
  const phoneOverview=phone&&(tab==='overview'||tab==='forecast');
  return <section className="page-content planning-page" aria-label="Planejamento financeiro">
    {phone?<h1 className="sr-only">Planejamento financeiro</h1>:<PageHeading title="Planejamento financeiro" subtitle="Organize previsões, compromissos, metas e reservas." />}
    <div className="planning-tabs planning-primary-tabs" role="tablist" aria-label="Grupos do planejamento" onKeyDown={event=>{
      const i=groups.findIndex(g=>g.id===group.id),next=event.key==='ArrowRight'?(i+1)%groups.length:event.key==='ArrowLeft'?(i+groups.length-1)%groups.length:event.key==='Home'?0:event.key==='End'?groups.length-1:-1;
      if(next>=0){event.preventDefault();const id=groups[next]!.id;selectGroup(id);document.getElementById('planning-group-'+id)?.focus();}
    }}><TabMark/>{groups.map(({id,label,Icon})=><button key={id} id={'planning-group-'+id} type="button" role="tab" aria-selected={group.id===id} aria-controls="planning-group-panel" tabIndex={group.id===id?0:-1} onClick={()=>selectGroup(id)}><Icon size={19} aria-hidden="true"/><span>{label}</span></button>)}</div>
    <div id="planning-group-panel" role="tabpanel" aria-labelledby={'planning-group-'+group.id}>
    {group.id!=='overview'?<div className="planning-secondary-tabs" role="tablist" aria-label="Seções do grupo" onKeyDown={event=>{
      const i=group.sections.findIndex(s=>s.id===tab),next=event.key==='ArrowRight'?(i+1)%group.sections.length:event.key==='ArrowLeft'?(i+group.sections.length-1)%group.sections.length:event.key==='Home'?0:event.key==='End'?group.sections.length-1:-1;
      if(next>=0){event.preventDefault();const id=group.sections[next]!.id;setTab(id);document.getElementById('planning-tab-'+id)?.focus();}
    }}><TabMark/>{group.sections.map(({id,label})=><button key={id} id={'planning-tab-'+id} type="button" role="tab" aria-selected={tab===id} aria-controls={'planning-panel-'+id} tabIndex={tab===id?0:-1} onClick={()=>setTab(id)}>{label}</button>)}</div>:null}
    <div {...(group.id==='overview'?{}:{role:'tabpanel','aria-labelledby':'planning-tab-'+tab})} ref={tabPanel} id={'planning-panel-'+tab} className="planning-tab-panel">
    {!phoneOverview&&(['overview','forecast','recurrences','cards','debt'] as PlanningSection[]).includes(tab)?<Fold title="Período" subtitle={monthLabel(month+'-01')+' · '+months+' meses'} icon={CalendarDays} color="var(--accent)"><div className="section-heading insight-heading"><NexoMonthField label="Mês inicial do planejamento" value={month} onChange={setMonth}/><label>Horizonte<NexoSelect aria-label="Horizonte" value={months} onChange={e=>setMonths(Number(e.target.value))}><option value={3}>3 meses</option><option value={6}>6 meses</option><option value={12}>12 meses</option></NexoSelect></label></div></Fold>:null}
    {liabilitySync&&(tab==='debt'||tab==='cards'||tab==='goals')?<LiabilitySyncPanel sync={liabilitySync}/>:null}
    {phoneOverview?<PhonePlanningOverview state={state} today={today} ownerId={ownerId} serverId={serverId} cloud={planningCloud} month={month} months={months} onMonth={setMonth} onMonths={setMonths} onMovements={onMovements} onGoals={()=>setTab('goals')} onRecurrences={()=>setTab('recurrences')}
      summary={<PlanningSummarySection forecast={forecast} obligations={obligations} gross={gross} month={month} months={months} onMovements={onMovements}/>}/>:null}
    {!phoneOverview&&(tab==='overview'||tab==='forecast')?<PlanningRegistrySummary key={ownerId+':'+(serverId??'local')} month={month} months={months} ownerId={ownerId} {...(serverId?{serverId}:{})} {...(planningCloud?{cloud:planningCloud}:{})} onGoals={()=>setTab('goals')} onRecurrences={()=>setTab('recurrences')}/>:null}
    {!phoneOverview&&(tab==='overview'||tab==='forecast')?<><PlanningSummarySection forecast={forecast} obligations={obligations} gross={gross} month={month} months={months} onMovements={onMovements}/><PlanningInsights months={months} month={month} state={state} today={today} ownerId={ownerId} serverId={serverId??'local'} onMovements={onMovements}/></>:tab==='budget'?<MonthlyBudget state={state} today={today} ownerId={ownerId} {...(budgetSync?{budgetSync}:{})} {...(serverId?{serverId}:{})}/>:tab==='debt'||tab==='cards'?<LiabilityPanel key={tab+':'+(serverId??'local')+':'+ownerId} mode={tab} connectedCardsPanel={connectedCardsPanel} connectedDebtPanel={connectedDebtPanel} syncAvailable={!!liabilitySync} state={state} today={today} month={month} months={months} ownerId={ownerId} {...(serverId?{serverId}:{})}/>:null}
    {personalTab?<PersonalPlanning key={(serverId??'local')+':'+ownerId} ownerId={ownerId} {...(serverId?{serverId}:{})} accounts={state.accounts} categories={state.categories} ledger={state} section={personalTab} projectionMonths={months} openBackup={openBackup&&tab==='goals'} {...(planningCloud?{cloud:planningCloud}:{})}/>:null}
    {tab==='goals'?(phone?<div className="nx-phone"><Fold title="Aportes declarados" subtitle="Registros separados das metas" icon={Layers} color="var(--nexo-cat-comida)"><GoalsPanel key={'p'+(serverId??'local')+':'+ownerId} ownerId={ownerId} syncAvailable={!!liabilitySync} today={today} {...(serverId?{serverId}:{})}/></Fold></div>:<details className="planning-backup"><summary>Aportes declarados (registros independentes)</summary><p className="form-note">Histórico separado de aportes declarados. Não soma nem substitui as metas e reservas acima; não cadastre a mesma meta duas vezes.</p><GoalsPanel key={(serverId??'local')+':'+ownerId} ownerId={ownerId} syncAvailable={!!liabilitySync} today={today} {...(serverId?{serverId}:{})}/></details>):null}
    </div></div>
  </section>;
}
