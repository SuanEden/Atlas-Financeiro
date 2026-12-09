import {jsonDigest} from '../sync/protocol';
export const MAX_INITIALIZATION_BYTES=1024*1024;
type Row=Record<string,unknown>;
function requireThat(condition:unknown,message:string):asserts condition{if(!condition)throw new Error(message);}
function object(value:unknown,label:string):Row{requireThat(value!==null&&typeof value==='object'&&!Array.isArray(value),label+' inválido.');return value as Row;}
function rows(value:unknown,label:string):Row[]{requireThat(Array.isArray(value)&&value.length<=1000,label+' inválido.');return value.map(v=>object(v,label));}
function empty(value:unknown,label:string){requireThat(Array.isArray(value)&&value.length===0,label+' deve estar vazio.');}
function key(value:unknown):string{requireThat(typeof value==='string'&&/^[a-z0-9][a-z0-9/-]{0,159}$/.test(value),'Chave lógica inválida.');return value;}
function name(value:unknown):string{requireThat(typeof value==='string'&&value.trim().length>0&&value.trim().length<=200,'Nome inválido.');return value.trim();}
function money(value:unknown,nullable=false):number|null{if(nullable&&value===null)return null;requireThat(typeof value==='number'&&Number.isSafeInteger(value)&&value>0&&value<=99999999999,'Valor em centavos inválido.');return value;}
function distinct(input:Row[],label:string){const keys=new Set<string>();for(const r of input){const k=key(r.key);name(r.name);requireThat(!keys.has(k),'Chave duplicada: '+label);keys.add(k);}return keys;}
function oneOf(value:unknown,choices:string[],label:string){requireThat(typeof value==='string'&&choices.includes(value),label+' inválido.');}
export type InitializationPreview={configurationKey:string;accounts:number;categories:number;goals:number;activeRecurrences:number;draftRecurrences:number;recurringCents:number;budgets:number;budgetCents:number;accountNames:string[];categoryNames:string[];goalNames:string[];recurrenceNames:string[]};
/** Read-only validation of the supported seed subset. No authorization, generation activation or writes. */
export async function inspectCleanInitialization(raw:string):Promise<InitializationPreview>{
 requireThat(new TextEncoder().encode(raw).length<=MAX_INITIALIZATION_BYTES,'Manifesto excede 1 MiB.');
 const root=object(JSON.parse(raw),'Manifesto');
 requireThat(root.format==='nexo-bank-clean-initialization'&&root.schemaVersion===1&&root.currency==='BRL'&&root.moneyUnit==='integer_centavos','Formato de configuração inicial incompatível.');
 const {integritySha256,...payload}=root;
 requireThat(typeof integritySha256==='string'&&integritySha256===await jsonDigest(payload),'Integridade do manifesto inválida.');
 const configurationKey=key(root.configurationKey);
 const reset=object(root.reset,'Reinicialização'),sync=object(reset.synchronization,'Sincronização');
 requireThat(reset.requested===true&&reset.scope==='authenticated_owner_only'&&reset.mode==='full_financial_generation_reset'&&reset.executeOnlyThroughVerifiedResetWorkflow===true&&sync.newGenerationRequired===true&&sync.rejectOldGenerationWrites===true&&sync.rejectOldBootstrapAndRecoveryIntoNewGeneration===true,'Manifesto não exige isolamento da geração.');
 const i=object(root.initialization,'Configuração');
 requireThat(i.mode==='seed_after_empty_checkpoint'&&i.applySeparatelyFromReset===true&&i.requiresUserReviewBeforeApplying===true&&i.allocateNewIdsServerSide===true,'Configuração exige etapa separada após base vazia.');
 const accounts=rows(i.accounts,'Contas'),categories=rows(i.categories,'Categorias'),goals=rows(i.goals,'Metas'),active=rows(i.recurrences,'Recorrências'),drafts=rows(i.draftRecurrences,'Rascunhos');
 distinct(accounts,'contas');distinct(categories,'categorias');distinct(goals,'metas');distinct([...active,...drafts],'recorrências');
 const byCategory=new Map(categories.map(c=>[key(c.key),c]));
 for(const a of accounts){oneOf(a.kind,['checking','savings','cash','digital','transport','investment','other'],'Tipo de conta');oneOf(a.availability,['free','reserved','restricted'],'Disponibilidade');requireThat(a.openingBalanceCents===null,'Não são permitidos saldos iniciais no manifesto.');}
 for(const c of categories){oneOf(c.kind,['expense','income','both'],'Tipo de categoria');const seen=new Set([key(c.key)]);let parent=c.parentKey;
  while(parent!==null){const k=key(parent);requireThat(!seen.has(k),'Hierarquia circular de categorias.');seen.add(k);const p=byCategory.get(k);requireThat(p,'Categoria superior não encontrada.');requireThat(p.kind===c.kind||p.kind==='both','Tipos incompatíveis na hierarquia.');parent=p.parentKey;}
 }
 function category(value:unknown,direction?:unknown){const c=byCategory.get(key(value));requireThat(c&&(direction===undefined||c.kind===direction||c.kind==='both'),'Categoria referenciada inválida.');return c;}
 for(const g of goals){oneOf(g.status,['active','paused','completed'],'Estado da meta');oneOf(g.priority,['high','medium','low','unset'],'Prioridade');money(g.targetCents,true);requireThat(g.accumulatedCents===null&&g.automaticContributionCents===0,'Meta com aporte ou patrimônio indevido.');empty(g.allocations,'Reservas');requireThat(g.deadline===null,'Prazo exige configuração posterior.');}
 let recurringCents=0;
 for(const r of active){requireThat(r.status==='active'&&r.direction==='expense'&&r.frequency==='monthly'&&r.createLedgerEvents===false&&r.accountKey===null&&r.dueDay===null&&r.startMonth===null,'Recorrência inicial incompatível.');category(r.categoryKey,'expense');recurringCents+=money(r.amountCents)!;}
 for(const r of drafts){requireThat(r.status==='draft'&&r.amountCents===null&&r.dueDay===null&&r.frequency==='monthly','Rascunho de recorrência incompatível.');category(r.categoryKey,'expense');}
 const budget=object(i.budget,'Orçamento'),limits=rows(budget.entries,'Limites');
 requireThat(budget.startMonth===null&&budget.status==='provisional'&&budget.countParentAndChildrenOnce===true,'Orçamento inicial deve permanecer provisório.');
 const budgetKeys=new Set<string>();let budgetCents=0;
 for(const r of limits){category(r.categoryKey,'expense');const k=key(r.categoryKey);requireThat(!budgetKeys.has(k),'Limite duplicado.');budgetKeys.add(k);budgetCents+=money(r.limitCents)!;}
 for(const k of budgetKeys){let parent=byCategory.get(k)!.parentKey;while(parent!==null){const pk=key(parent);requireThat(!budgetKeys.has(pk),'Limites de categoria e subcategoria sobrepostos.');parent=byCategory.get(pk)!.parentKey;}}
 requireThat(budgetCents===budget.categoryLimitsTotalCents,'Total de limites divergente.');
 const policy=object(i.contributionPolicy,'Política de aportes'),investments=object(i.investments,'Investimentos'),classification=object(i.classification,'Classificação'),income=object(i.incomeForecast,'Previsão de receita');
 requireThat(policy.automaticContributionCents===0&&policy.allowAutomaticTransfers===false&&investments.allowAutomaticInvestment===false&&income.createLedgerEvents===false&&income.activateRecurrence===false,'O manifesto não pode executar movimentações automáticas.');
 empty(investments.positions,'Posições de investimento');empty(classification.activeRules,'Regras ativas');
 for(const field of ['newLedgerEvents','newLiabilities','newCardRecords','newBankConnections'])empty(i[field],field);
 return {configurationKey,accounts:accounts.length,categories:categories.length,goals:goals.length,activeRecurrences:active.length,draftRecurrences:drafts.length,recurringCents,budgets:limits.length,budgetCents,accountNames:accounts.map(a=>name(a.name)),categoryNames:categories.map(c=>name(c.name)),goalNames:goals.map(g=>name(g.name)),recurrenceNames:[...active,...drafts].map(r=>name(r.name))};
}
