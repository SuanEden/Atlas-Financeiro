import {usePush} from './push/PushMenuButton';
import type {PushPort} from './push/reminders';
import {animateThemeChange,trackCardLight,useRecordHighlights} from './ui/motion';
import {readConfirmedBillPayments,dismissBillPayment,removeBillPaymentLink,type ConfirmedBillPayment} from './application/connected-bills';
import {pluggyMappingKey} from './application/pluggy-mapping-key';
import {liabilityPosition} from './domain/liabilities';
import {IntelligencePanel,InvoiceLinkDialog,useInvoiceRecords} from './ui/IntelligencePanel';
import {keywordCandidates,readKeywordRules,writeKeywordRules,upsertKeywordRule,keywordChanged,containsPhrase} from './application/keyword-rules';
import {addBankRefundLink,bankRefundCandidates,confirmedBankRefunds,type BankRefundLink} from './domain/bank-refunds';
import {readBankRefundLinks,writeBankRefundLinks,refundLinksChanged} from './application/bank-refund-links';
import {BankRefundForm} from './ui/BankRefundForm';
import {readRemovedAccounts,writeRemovedAccounts,removeArchivedAccounts,accountListChanged,type RemovedAccount} from './application/removed-accounts';
import {readOverrides,writeOverrides,updateOverrides,projectCategories,overridesChanged,exportCategoryOverrides,restoreCategoryOverrides,earlierMatches,type CategoryOverride} from './application/category-overrides';
import {ReclassifyForm} from './ui/ReclassifyForm';
import {savePattern,patternKey} from './application/category-patterns';
import {AccountImportPanel} from './ui/AccountImportPanel';
import {classifyAccountImport,type AccountImportRow} from './application/account-import';
import type {AuxiliarySnapshotSyncView} from './ui/use-auxiliary-sync';
import type {LiabilitySyncView} from './ui/use-liability-sync';
import type { BudgetSyncView } from './ui/use-budget-sync';
import { resolveLibrarySelection,findLibraryMatch } from './application/category-library';
import { WorkspaceLoading } from './ui/WorkspaceLoading';
import { RefreshCw, CloudCheck, CloudOff, CloudUpload,
  HardDrive,
  Gauge,
  Cloud,
  Landmark,
  Home,
  MoreHorizontal,
  ChevronRight,
  ListRestart,
  Moon,
  Plus,
  Sun,
  Tags,
  WalletCards,
  TrendingUp,
  CalendarDays,
  Info,
  X,
} from 'lucide-react';
import { useRef, useState, useEffect, useMemo, type ReactNode } from 'react';
import { refreshAtlas } from './pwa/refresh';
import { queueGranary } from './ui/granary';
import {DiagnosticsPanel} from './ui/DiagnosticsPanel';
import {hideMoneyIn,setDisplayPref,useDisplayPref} from './ui/display-prefs';
import {ALargeSmall} from 'lucide-react';
import {usePhone} from './ui/use-phone';
import {AutomaticBackupPanel} from './ui/AutomaticBackupPanel';
import {serializeLocalBackup} from './backup/local-backup';
import {
  createAccountCommand,
  createCategoryCommand,
  createTransactionCommand,
  reconcileAccountCommand,
  replaceEventCommand,
  reverseEventCommand,
  type CreateAccountInput,
  type AccountReconciliationInput,
  type CreateCategoryInput,
  type TransactionInput,
} from './application';
import { isEntitySelectable, type Account, type Category, type FinancialEvent } from './domain';
import { AccountForm, AccountReconciliationForm, CategoryForm, DialogFrame, MetadataEditForm, TransactionForm } from './ui/Forms';
import { AccountsView, BackupView, CategoriesView, Dashboard, MovementsView, PlanningView, type PlanningSection, type Page } from './ui/Views';
import {TabMark,useTabSlide} from './ui/tab-motion';
import { NexoTasksLink } from './ui/NexoTasksLink';
import { ShareDialog } from './ui/ShareDialog';
import {dismissFixedBill,fixedBillsChanged,projectFixedBills,readFixedBills,writeFixedBills,type FixedBillData} from './ui/fixed-bills';
import {dismissOwnTransfer,ownTransfersChanged,projectOwnTransfers,readOwnTransfers,writeOwnTransfers,type OwnTransferData} from './ui/own-transfers';
import {dismissAutoRefund,useAutomation} from './ui/use-automation';
import {AutomationNote} from './ui/AutomationNote';
import {DueSoonCard,reminderDates} from './ui/DueSoonCard';
import {TemporaryCleanupPanel} from './ui/TemporaryCleanupPanel';
import type {CleanupProtection} from './ui/temporary-cleanup';
import {activeEventIds} from './ui/financial-view';
import { useLocalFinance } from './ui/use-local-finance';
import type { PlanningCloudPort } from './planning/cloud-model';

/* categorias mais usadas primeiro: viram os botões grandes da escolha no celular */
function popularCategories(events:readonly FinancialEvent[]){
  const uses=new Map<string,number>();
  for(const event of events)if(event.categoryId)uses.set(event.categoryId,(uses.get(event.categoryId)??0)+1);
  return [...uses].sort((a,b)=>b[1]-a[1]).map(([id])=>id);
}

type Modal =
  | { type: 'share' }
  | { type: 'account' }
  | { type: 'reconcile'; account: Account }
  | { type: 'category' }
  | { type: 'edit_account'; account: Account }
  | { type: 'edit_category'; category: Category }
  | { type: 'delete_entity'; entity: Account | Category; kind: 'account' | 'category' }
  | { type: 'transaction'; initial?: FinancialEvent; kind?: TransactionInput['kind'] }
  | { type: 'reverse'; event: FinancialEvent }
  | { type: 'reclassify'; ids: string[] }
  | { type: 'apply_earlier'; ids: string[]; categoryId: string }
  | { type: 'remove_archived_accounts'; ids: string[]; kind?:'account'|'category' }
  | { type: 'bank_refund'; refundId:string }
  | {type:'invoice_link';eventId:string};

const desktopNavigation = [
  { page: 'dashboard' as const, label: 'Início', Icon: Home },
  { page: 'movements' as const, label: 'Movimentações', Icon: ListRestart },
  { page: 'accounts' as const, label: 'Contas', Icon: WalletCards },
  { page: 'investments' as const, label: 'Investimentos', Icon: TrendingUp },
  { page: 'planning' as const, label: 'Planejamento', Icon: CalendarDays },
  { page: 'categories' as const, label: 'Categorias', Icon: Tags },
];

export function App({bankPanel}:{bankPanel?:ReactNode}={}) {
  return <FinancialWorkspace finance={useLocalFinance()} bankPanel={bankPanel} />;
}

export function FinancialWorkspace({pushPort,finance,sessionControls,sessionManagement,factoryResetPanel,seedConfiguration,budgetSync,liabilitySync,assetSync,planningCloud,readCleanupProtection,integration=false,entityManagementEnabled=true,exportJson,importJson,serverId,bankPanel,connectedCardsPanel,connectedDebtPanel,syncing=false,cloudSign,testMode=false}:{pushPort?:PushPort;cloudSign?:{tone:'synced'|'pending'|'offline';label:string}|undefined;finance:ReturnType<typeof useLocalFinance>;sessionControls?:ReactNode;sessionManagement?:ReactNode;factoryResetPanel?:ReactNode;seedConfiguration?:(raw:string)=>Promise<string>;budgetSync?:BudgetSyncView;liabilitySync?:LiabilitySyncView;assetSync?:AuxiliarySnapshotSyncView;planningCloud?:PlanningCloudPort;readCleanupProtection?:()=>Promise<CleanupProtection>;integration?:boolean;entityManagementEnabled?:boolean;exportJson?:()=>Promise<string>;importJson?:(json:string)=>Promise<number>;serverId?:string;bankPanel?:ReactNode;connectedCardsPanel?:ReactNode;connectedDebtPanel?:ReactNode;syncing?:boolean;testMode?:boolean}) {
  const { state, loading, busy, error, clearError, execute, modifyEntity, recover, readState, context, userId } = finance;
  useRecordHighlights('finance:'+userId+':'+(serverId??'local'),loading,[...state.accounts,...state.categories,...state.events]);
  const classificationScope=(serverId??'local')+':'+userId;
  const [classification,setClassification]=useState<{scope:string;rows:CategoryOverride[];error:string}>({scope:'',rows:[],error:''});
  useEffect(()=>{const refresh=()=>{try{setClassification({scope:classificationScope,rows:readOverrides(localStorage,classificationScope),error:''});}catch{setClassification({scope:classificationScope,rows:[],error:'Não foi possível ler as classificações locais.'});}};refresh();window.addEventListener('storage',refresh);window.addEventListener(overridesChanged,refresh);return()=>{window.removeEventListener('storage',refresh);window.removeEventListener(overridesChanged,refresh);};},[classificationScope]);
  const [refundState,setRefundState]=useState<{scope:string;rows:BankRefundLink[];error:string}>({scope:'',rows:[],error:''});
  useEffect(()=>{const refresh=()=>{try{setRefundState({scope:classificationScope,rows:readBankRefundLinks(localStorage,classificationScope),error:''});}catch{setRefundState({scope:classificationScope,rows:[],error:'Não foi possível ler vínculos locais de estorno.'});}};refresh();window.addEventListener('storage',refresh);window.addEventListener(refundLinksChanged,refresh);return()=>{window.removeEventListener('storage',refresh);window.removeEventListener(refundLinksChanged,refresh);};},[classificationScope]);
  const [ownTransfers,setOwnTransfers]=useState<{scope:string;data:OwnTransferData}>({scope:'',data:{links:[],dismissed:[]}});
  useEffect(()=>{const refresh=()=>{try{setOwnTransfers({scope:classificationScope,data:readOwnTransfers(localStorage,classificationScope)});}catch{setOwnTransfers({scope:classificationScope,data:{links:[],dismissed:[]}});}};refresh();window.addEventListener('storage',refresh);window.addEventListener(ownTransfersChanged,refresh);return()=>{window.removeEventListener('storage',refresh);window.removeEventListener(ownTransfersChanged,refresh);};},[classificationScope]);
  const [fixedBills,setFixedBills]=useState<{scope:string;data:FixedBillData}>({scope:'',data:{links:[],dismissed:[]}});
  useEffect(()=>{const refresh=()=>{try{setFixedBills({scope:classificationScope,data:readFixedBills(localStorage,classificationScope)});}catch{setFixedBills({scope:classificationScope,data:{links:[],dismissed:[]}});}};refresh();window.addEventListener('storage',refresh);window.addEventListener(fixedBillsChanged,refresh);return()=>{window.removeEventListener('storage',refresh);window.removeEventListener(fixedBillsChanged,refresh);};},[classificationScope]);
  const displayState=useMemo(()=>projectFixedBills(projectOwnTransfers({...projectCategories(state,userId,classification.scope===classificationScope?classification.rows:[]),bankRefundLinks:refundState.scope===classificationScope?refundState.rows:[]},userId,ownTransfers.scope===classificationScope?ownTransfers.data.links:[]),userId,fixedBills.scope===classificationScope?fixedBills.data.links:[]),[state,userId,classification,classificationScope,refundState,ownTransfers,fixedBills]);
  const [removedAccounts,setRemovedAccounts]=useState<{scope:string;rows:RemovedAccount[];error:string}>({scope:'',rows:[],error:''});
  const [removingArchived,setRemovingArchived]=useState(false);
  const removingLock=useRef(false);
  useEffect(()=>{const refresh=()=>{try{setRemovedAccounts({scope:classificationScope,rows:readRemovedAccounts(localStorage,classificationScope),error:''});}catch{setRemovedAccounts({scope:classificationScope,rows:[],error:'Não foi possível ler as exclusões locais. Nenhum registro foi apagado.'});}};refresh();window.addEventListener('storage',refresh);window.addEventListener(accountListChanged,refresh);return()=>{window.removeEventListener('storage',refresh);window.removeEventListener(accountListChanged,refresh);};},[classificationScope]);
  const removedRows=removedAccounts.scope===classificationScope?removedAccounts.rows:[];
  const [page, setPage] = useState<Page | 'banks' | 'more' | 'investments' | 'planning'>(()=>{const view=new URLSearchParams(location.search).get('view');return view==='backup'?'backup':view==='banks'&&integration?'banks':'dashboard';});
  const settingsTabs=useRef<HTMLDivElement>(null);
  useTabSlide(()=>settingsTabs.current?.nextElementSibling,page==='categories'?0:page==='backup'?1:-1);
  const [planningEntry,setPlanningEntry]=useState<{section:PlanningSection;backup:boolean;visit?:number}>({section:'overview',backup:false});
  /* aba do Planejamento que está na tela, para a barra marcar "Limites" */
  const [planningSection,setPlanningSection]=useState<PlanningSection>('overview');
  const [reviewExpenses,setReviewExpenses]=useState(false);
  const [modal, setModal] = useState<Modal>();
  const [notice, setNotice] = useState('');
  const [deleteFailure, setDeleteFailure] = useState('');
  // Navigation is presentation-only; financial state remains unchanged.
  const [dark, setDark] = useState(() => localStorage.getItem('atlas-financeiro:theme:v2') !== 'light');
  const today = context.today();
  const [refreshing,setRefreshing]=useState(false);
  const [refreshError,setRefreshError]=useState('');
  const refreshLock=useRef(false);
  const refreshBlocked=loading||busy||syncing||!!modal;
  const smallScreen=usePhone(),hideValues=useDisplayPref('hide-values'),largeText=useDisplayPref('large-text');
  useEffect(()=>smallScreen&&hideValues?hideMoneyIn(document.body):undefined,[smallScreen,hideValues]);
  useEffect(()=>{document.documentElement.toggleAttribute('data-large-text',largeText);},[largeText]);
  const blockedRef=useRef(refreshBlocked);
  blockedRef.current=refreshBlocked;
  async function refreshVersion(){
    if(refreshLock.current||blockedRef.current)return;
    refreshLock.current=true;setRefreshing(true);setRefreshError('');
    try{queueGranary();await refreshAtlas(()=>!blockedRef.current);}
    catch(reason){queueGranary(false);setRefreshError(reason instanceof Error?reason.message:'Não foi possível atualizar. Tente novamente.');}
    finally{refreshLock.current=false;setRefreshing(false);}
  }
  const refreshProps={onRefresh:()=>void refreshVersion(),refreshing,refreshDisabled:refreshBlocked||refreshing};

  function toggleTheme(event:React.MouseEvent<HTMLButtonElement>) {
    const next=!dark;
    animateThemeChange(event.currentTarget,()=>{
      localStorage.setItem('atlas-financeiro:theme:v2',next?'dark':'light');
      document.documentElement.dataset.atlasOpeningTheme=next?'dark':'light';
      setDark(next);
    });
  }

  async function saveAccount(input: CreateAccountInput) {
    await execute(createAccountCommand(input, context));
    setNotice('Conta salva neste dispositivo.');
    setModal(undefined);
  }

  async function importAccounts(rows:AccountImportRow[],restoreIds:string[]){
    let created=0,restored=0,skipped=0;
    const approved=new Set(restoreIds);
    if(approved.size&&(!integration||!entityManagementEnabled))throw new Error('A reativação exige sincronização autorizada.');
    try{
      for(const row of rows){
        const current=await readState();
        const match=classifyAccountImport(row,current.accounts,current.entityLifecycles??[],userId);
        if(match.status==='archived'&&approved.has(match.account.id)){
          await finance.restoreEntity('account',match.account.id);restored++;continue;
        }
        if(match.status!=='new'){skipped++;continue;}
        await execute(createAccountCommand({...row,openingDate:context.today()},context));created++;
      }
      return {created,restored,skipped};
    }catch(reason){throw new Error(created+' conta(s) criada(s), '+restored+' reativada(s) antes da interrupção. '+(reason instanceof Error?reason.message:'Tente novamente.'));}
  }

  async function saveReconciliation(input: AccountReconciliationInput) {
    if(!isEntitySelectable(state.entityLifecycles??[],userId,'account',input.accountId))throw new Error('Reative a conta antes de conciliar.');
    await execute(reconcileAccountCommand(state, input, context));
    setNotice('Saldo inicial registrado. Confira a condição e a data de referência na conta.');
    setModal(undefined);
  }

  async function saveCategory(input: CreateCategoryInput) {
    await execute(createCategoryCommand(input, context));
    setNotice('Categoria salva neste dispositivo.');
    setModal(undefined);
  }

  async function importCategoryLibrary(keys:string[]):Promise<number>{
    const templates=resolveLibrarySelection(keys),resolved=new Map<string,string>();let created=0;
    try{
      for(const template of templates){
        const parentId=template.parentKey?resolved.get(template.parentKey):undefined;
        if(template.parentKey&&!parentId)throw new Error('Categoria superior não encontrada.');
        const current=await readState();
        const match=findLibraryMatch(current,template,parentId);
        if(match){resolved.set(template.key,match.id);continue;}
        const cmd=createCategoryCommand({name:template.name,kind:template.kind,...(parentId?{parentId}:{})},context);
        const category=cmd.aggregate.categories?.[0];
        if(!category)throw new Error('Categoria não preparada.');
        await execute(cmd);resolved.set(template.key,category.id);created++;
      }
      return created;
    }catch(e){throw new Error(created+' categorias adicionadas antes da interrupção. '+(e instanceof Error?e.message:'Confira a conexão e tente novamente.'));}
  }
  async function saveMetadata(changes:{name:string;kind:string;availability?:string;parentId?:string}) {
    if(modal?.type!=='edit_account'&&modal?.type!=='edit_category')return;
    const kind=modal.type==='edit_account'?'account':'category';
    const id=modal.type==='edit_account'?modal.account.id:modal.category.id;
    await modifyEntity('edit',kind,id,changes);
    setNotice('Alterações salvas neste dispositivo.');
    setModal(undefined);
  }

  async function restoreEntity(kind:'account'|'category',id:string) {
    await finance.restoreEntity(kind,id);
    setNotice(kind==='account'?'Conta reativada.':'Categoria reativada.');
  }

  async function confirmRemoveArchived(){
    if(modal?.type!=='remove_archived_accounts'||removingLock.current)return;
    const ids=modal.ids,kind=modal.kind??'account';removingLock.current=true;setRemovingArchived(true);setDeleteFailure('');
    try{
      const work=async()=>{const raw=await readState();const rows=removeArchivedAccounts(raw,userId,ids,readRemovedAccounts(localStorage,classificationScope),kind);writeRemovedAccounts(localStorage,classificationScope,rows);setRemovedAccounts({scope:classificationScope,rows,error:''});window.dispatchEvent(new Event(accountListChanged));};
      if(navigator.locks)await navigator.locks.request('nexo-removed-accounts:'+classificationScope,work);else await work();
      setNotice(ids.length+' '+(kind==='category'?'categoria(s)':'conta(s)')+' excluída(s) da lista neste dispositivo. Histórico preservado.');setModal(undefined);
    }catch(reason){setDeleteFailure(reason instanceof Error?reason.message:'Não foi possível excluir da lista.');}
    finally{removingLock.current=false;setRemovingArchived(false);}
  }
  async function undoListRemoval(kind:'account'|'category'='account'){
    try{
      const work=()=>{const rows=readRemovedAccounts(localStorage,classificationScope).filter(r=>(r.kind??'account')!==kind);writeRemovedAccounts(localStorage,classificationScope,rows);setRemovedAccounts({scope:classificationScope,rows,error:''});window.dispatchEvent(new Event(accountListChanged));};
      if(navigator.locks)await navigator.locks.request('nexo-removed-accounts:'+classificationScope,work);else work();
      setNotice('Os registros arquivados excluídos da lista voltaram a aparecer. Nenhum foi reativado.');
    }catch(reason){setNotice(reason instanceof Error?reason.message:'Não foi possível restaurar a lista.');}
  }
  const removalProps={removedRows,removalError:removedAccounts.error,onRemoveArchived:(ids:string[])=>{setDeleteFailure('');setModal({type:'remove_archived_accounts',ids});},onUndoRemoval:()=>void undoListRemoval()};
  async function deleteEntity() {
    if(modal?.type!=='delete_entity')return;
    const {entity,kind}=modal;
    setDeleteFailure('');
    try {
      if(kind==='account'){
        const links=JSON.parse(localStorage.getItem(pluggyMappingKey(userId,serverId))||'{}') as Record<string,{atlasAccountId?:string}>;
        if(Object.values(links).some(row=>row?.atlasAccountId===entity.id))
          throw new Error('Desative primeiro a importação bancária vinculada a esta conta.');
      }
      await modifyEntity('delete',kind,entity.id);
      setNotice(integration?(kind==='account'?'Conta arquivada.':'Categoria arquivada.'):(kind==='account'?'Conta sem movimentações excluída.':'Categoria não utilizada excluída.'));
      setModal(undefined);
    } catch (reason) {
      setDeleteFailure(reason instanceof Error ? reason.message : 'Não foi possível excluir.');
    }
  }

  async function saveTransaction(input: TransactionInput, rememberPattern=false,keyword?:string) {
    const editingEvent=modal?.type==='transaction'?modal.initial:undefined;
    if(!isEntitySelectable(state.entityLifecycles??[],userId,'account',input.accountId)&&(!editingEvent||editingEvent.accountId!==input.accountId))throw new Error('Escolha uma conta ativa para o novo lançamento.');
    if(input.transferAccountId&&!isEntitySelectable(state.entityLifecycles??[],userId,'account',input.transferAccountId)&&(!editingEvent||editingEvent.transferAccountId!==input.transferAccountId))throw new Error('A conta de destino está arquivada.');
    if(input.categoryId&&!isEntitySelectable(state.entityLifecycles??[],userId,'category',input.categoryId)&&(!editingEvent||editingEvent.categoryId!==input.categoryId))throw new Error('Escolha uma categoria ativa.');
    if (modal?.type === 'transaction' && modal.initial !== undefined) {
      await execute(replaceEventCommand(state, modal.initial.id, input, context));
    } else {
      await execute(createTransactionCommand(input, context));
    }
    let message='Lançamento salvo neste dispositivo.';
    if(rememberPattern&&(input.kind==='expense'||input.kind==='income')&&input.categoryId){try{savePattern(localStorage,(serverId??'local')+':'+userId,input.description,input.categoryId,{kind:input.kind,accountId:input.accountId});message+=' Padrão memorizado neste dispositivo.';}catch{message+=' O padrão não pôde ser salvo; o lançamento foi preservado.';}}
    if(keyword&&input.categoryId&&(input.kind==='expense'||input.kind==='income')){try{if(!containsPhrase(input.description,keyword))throw new Error('Palavra não encontrada na descrição.');const categoryId=input.categoryId,kind=input.kind;const work=()=>{writeKeywordRules(localStorage,classificationScope,upsertKeywordRule(readKeywordRules(localStorage,classificationScope),{id:crypto.randomUUID(),phrase:keyword,kind,accountId:input.accountId,categoryId}));window.dispatchEvent(new Event(keywordChanged));};if(navigator.locks)await navigator.locks.request('nexo-keywords:'+classificationScope,work);else work();message+=' Palavra-chave autorizada.';}catch{message+=' Lançamento salvo, mas a palavra-chave não pôde ser memorizada.';}}
    if(input.kind==='expense'&&!input.categoryId)message+=' Encaminhado à fila de revisão de categorias.';
    setNotice(message);
    setModal(undefined);
  }

  async function confirmReverse() {
    if (modal?.type !== 'reverse') return;
    try {
      const refunds=confirmedBankRefunds(displayState);if(refunds.has(modal.event.id)||[...refunds.values()].some(e=>e.id===modal.event.id))throw new Error('Desvincule o estorno bancário antes de realizar uma correção técnica.');
      await execute(reverseEventCommand(state, modal.event.id, context));
      setNotice('Estorno salvo. O histórico foi preservado.');
      setModal(undefined);
    } catch { /* Keep the confirmation open; execute reports persistence errors. */ }
  }

  function downloadClassificationBackup(){
    try{const json=exportCategoryOverrides(readOverrides(localStorage,classificationScope),classificationScope);
      const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='nexo-classificacoes.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(reason){setNotice(reason instanceof Error?reason.message:'Não foi possível exportar.');}
  }
  async function importClassificationBackup(file:File){
    try{if(file.size>4*1024*1024)throw new Error('Arquivo acima de 4 MiB.');const json=await file.text();
      const work=async()=>{const raw=await readState();const rows=restoreCategoryOverrides(json,classificationScope,readOverrides(localStorage,classificationScope),raw,userId);writeOverrides(localStorage,classificationScope,rows);setClassification({scope:classificationScope,rows,error:''});window.dispatchEvent(new Event(overridesChanged));};
      if(navigator.locks)await navigator.locks.request('nexo-category-overrides:'+classificationScope,work);else await work();
      setNotice('Classificações importadas sem substituir registros conflitantes.');
    }catch(reason){setNotice(reason instanceof Error?reason.message:'Não foi possível importar.');}
  }
  async function updateRefundLink(refundId:string,expenseId?:string){
    const work=async()=>{const raw=await readState();const rows=readBankRefundLinks(localStorage,classificationScope);const next=expenseId?addBankRefundLink(raw,userId,rows,refundId,expenseId):rows.filter(r=>r.refundId!==refundId);writeBankRefundLinks(localStorage,classificationScope,next);if(!expenseId)dismissAutoRefund(classificationScope,refundId);setRefundState({scope:classificationScope,rows:next,error:''});window.dispatchEvent(new Event(refundLinksChanged));};
    if(navigator.locks)await navigator.locks.request('nexo-refund:'+classificationScope,work);else await work();
    setNotice(expenseId?'Estorno bancário vinculado. Nenhuma movimentação adicional foi criada.':'Vínculo de estorno removido. Movimentações preservadas.');setModal(undefined);
  }
  async function saveReclassification(categoryId:string|null,rememberPattern=false,keyword?:string){
    if(modal?.type!=='reclassify')return;
    const ids=modal.ids;
    const work=async()=>{const current=await readState();const next=updateOverrides(readOverrides(localStorage,classificationScope),current,userId,ids,categoryId);writeOverrides(localStorage,classificationScope,next);setClassification({scope:classificationScope,rows:next,error:''});window.dispatchEvent(new Event(overridesChanged));};
    if(navigator.locks)await navigator.locks.request('nexo-category-overrides:'+classificationScope,work);else await work();
    let message='Classificação local atualizada. Valores e histórico preservados.';
    const event=ids.length===1?state.events.find(e=>e.id===ids[0]):undefined;
    if(rememberPattern&&categoryId&&event&&(event.kind==='expense'||event.kind==='income')){try{savePattern(localStorage,classificationScope,event.description,categoryId,{kind:event.kind,accountId:event.accountId});message+=' Padrão memorizado para esta conta.';}catch{message+=' Classificação salva, mas o padrão não pôde ser memorizado.';}}
    if(keyword&&categoryId&&event&&(event.kind==='income'||event.kind==='expense')){try{if(!containsPhrase(event.description,keyword))throw new Error('Palavra não encontrada na descrição.');const work=()=>{writeKeywordRules(localStorage,classificationScope,upsertKeywordRule(readKeywordRules(localStorage,classificationScope),{id:crypto.randomUUID(),phrase:keyword,kind:event.kind as 'income'|'expense',accountId:event.accountId,categoryId}));window.dispatchEvent(new Event(keywordChanged));};if(navigator.locks)await navigator.locks.request('nexo-keywords:'+classificationScope,work);else work();message+=' Palavra-chave autorizada.';}catch{message+=' Classificação salva, mas a palavra-chave não pôde ser memorizada.';}}
    setNotice(message);
    /* só quando a pessoa pediu para lembrar: pergunta se os anteriores iguais mudam junto */
    const learned=categoryId&&event&&(rememberPattern||keyword)?categoryId:undefined;
    const earlier=learned&&event?earlierMatches(displayState,userId,event,learned,keyword?description=>containsPhrase(description,keyword):description=>patternKey(description)===patternKey(event.description)):[];
    setModal(learned&&earlier.length?{type:'apply_earlier',ids:earlier,categoryId:learned}:undefined);
  }
  async function applyEarlier(ids:string[],categoryId:string){
    const work=async()=>{const current=await readState();let next=readOverrides(localStorage,classificationScope);
      for(let i=0;i<ids.length;i+=200)next=updateOverrides(next,current,userId,ids.slice(i,i+200),categoryId);
      writeOverrides(localStorage,classificationScope,next);setClassification({scope:classificationScope,rows:next,error:''});window.dispatchEvent(new Event(overridesChanged));};
    try{
      if(navigator.locks)await navigator.locks.request('nexo-category-overrides:'+classificationScope,work);else await work();
      setNotice(ids.length===1?'O lançamento anterior também mudou.':'Os '+ids.length+' lançamentos anteriores também mudaram.');
    }catch{setNotice('Não foi possível mudar os anteriores. Nada foi alterado neles.');}
    setModal(undefined);
  }
  async function useGroupCategory(ids:string[],categoryId:string){
    const work=async()=>{const current=await readState(),next=updateOverrides(readOverrides(localStorage,classificationScope),current,userId,ids,categoryId);writeOverrides(localStorage,classificationScope,next);setClassification({scope:classificationScope,rows:next,error:''});window.dispatchEvent(new Event(overridesChanged));};
    try{
      if(navigator.locks)await navigator.locks.request('nexo-category-overrides:'+classificationScope,work);else await work();
      setNotice(ids.length===1?'Categoria salva neste dispositivo.':ids.length+' lançamentos ganharam a categoria.');
    }catch{setNotice('Não foi possível salvar a categoria. Nada foi alterado.');}
  }
  async function applyKeywordCategories(ids:string[],categoryId:string){
   const work=async()=>{const current=await readState(),prior=readOverrides(localStorage,classificationScope);const projected={...projectCategories(current,userId,prior),bankRefundLinks:readBankRefundLinks(localStorage,classificationScope)};const matches=keywordCandidates(projected,userId,readKeywordRules(localStorage,classificationScope)).matches;
    if(!ids.every(id=>matches.some(m=>m.event.id===id&&m.categoryIds.includes(categoryId))))throw new Error('As sugestões mudaram. Confira novamente.');
    const next=updateOverrides(prior,current,userId,ids,categoryId);writeOverrides(localStorage,classificationScope,next);setClassification({scope:classificationScope,rows:next,error:''});window.dispatchEvent(new Event(overridesChanged));};
   if(navigator.locks)await navigator.locks.request('nexo-category-overrides:'+classificationScope,work);else await work();
  }
  const openLimits=()=>{setPlanningEntry(entry=>({section:'budget',backup:false,visit:(entry.visit??0)+1}));setPlanningSection('budget');setPage('planning');};
  const openCards=()=>{setModal(undefined);setPlanningEntry({section:'cards',backup:false});setPage('planning');};
  const invoiceRecords=useInvoiceRecords(userId,serverId??'local');
  const pushDates=useMemo(()=>pushPort?reminderDates(displayState,invoiceRecords.records,today):[],[pushPort,displayState,invoiceRecords.records,today]);
  const pushButton=usePush(pushPort,pushDates,setNotice);
  const automation=useAutomation({ready:!loading&&!testMode&&classification.scope===classificationScope&&refundState.scope===classificationScope&&ownTransfers.scope===classificationScope&&fixedBills.scope===classificationScope,state:displayState,owner:userId,serverId:serverId??'local',today,records:invoiceRecords.records});
  const [connectedLinks,setConnectedLinks]=useState<ConfirmedBillPayment[]>([]);
  useEffect(()=>{const load=()=>{try{setConnectedLinks(readConfirmedBillPayments(localStorage,classificationScope));}catch{setConnectedLinks([]);}};load();window.addEventListener('storage',load);window.addEventListener('atlas:card-payment-links-changed',load);return()=>{window.removeEventListener('storage',load);window.removeEventListener('atlas:card-payment-links-changed',load);};},[classificationScope]);
  function unlinkInvoice(eventId:string){
    const link=connectedLinks.find(l=>l.eventId===eventId);
    if(!link||!window.confirm('Desfazer o vínculo deste pagamento com a fatura? Nenhum lançamento é apagado.'))return;
    try{dismissBillPayment(localStorage,classificationScope,link.cardId,link.paymentId);removeBillPaymentLink(localStorage,classificationScope,link.cardId,link.paymentId);window.dispatchEvent(new Event('atlas:card-payment-links-changed'));setNotice('Vínculo desfeito. Ele não volta sozinho neste aparelho.');}
    catch{setNotice('Não foi possível desfazer o vínculo.');}
  }
  const invoiceStatuses=useMemo(()=>{const position=liabilityPosition(invoiceRecords.records,displayState,today);const result:Record<string,{paid:bigint;names:string[];connected?:boolean}>=Object.create(null);
   for(const r of invoiceRecords.records){if(r.kind!=='allocation'||position.invalid.includes(r.id))continue;const due=position.dues.find(d=>d.id===r.target&&d.kind==='card');if(!due)continue;const prev=result[r.eventId]??{paid:0n,names:[]};result[r.eventId]={paid:prev.paid+BigInt(r.amountCents),names:[...new Set([...prev.names,due.name+' · '+due.date])]};}
   for(const link of connectedLinks)result[link.eventId]={paid:BigInt(link.amountCents),names:['cartão do banco'],connected:true};
   return result;},[invoiceRecords.records,displayState,today,connectedLinks]);
  const intelligence=<IntelligencePanel records={invoiceRecords.records} state={displayState} owner={userId} server={serverId??'local'} today={today} onApply={applyKeywordCategories} onReview={()=>{setReviewExpenses(true);setPage('movements');}} onRefund={id=>setModal({type:'bank_refund',refundId:id})} onCards={openCards} onInvoice={eventId=>setModal({type:'invoice_link',eventId})}/>;
  const openTransaction = () => setModal({ type: 'transaction' });

  return (
    <main className="app-shell" data-theme={dark ? 'dark' : 'light'} onPointerMove={trackCardLight}>
      <aside className="sidebar" inert={loading||undefined}>
        <Brand onShare={() => setModal({ type: 'share' })} {...refreshProps} />
        <div className="sidebar-section-label">ESPAÇO FINANCEIRO</div>
        <nav aria-label="Navegação principal">{[...desktopNavigation, ...(integration || bankPanel !== undefined ? [{page:'banks' as const,label:'Bancos',Icon:Landmark}] : [])].map(({ page: target, label, Icon }) => <button className={page === target ? 'is-active' : ''} key={target} aria-current={page===target?'page':undefined} onClick={() => {setReviewExpenses(false);if(target==='planning')setPlanningEntry({section:'overview',backup:false});setPage(target);}}><Icon size={19} /><span>{label}</span></button>)}</nav>
        <NexoTasksLink placement="sidebar" />
        <button type="button" aria-label="Central de dados" className={'sidebar-cloud-hint sidebar-cloud-link'+(page==='backup'?' is-active':'')} onClick={()=>setPage('backup')} aria-current={page==='backup'?'page':undefined}>
          <span className="sidebar-cloud-link-icon"><Cloud size={19}/></span>
          <span className="sidebar-cloud-link-copy"><strong>Central de dados</strong><small>{integration?'Cópia local ativa':'Dados neste dispositivo'} · {loading?'—':state.outbox.length} pendente{state.outbox.length===1?'':'s'}</small></span>
          <ChevronRight size={17} className="sidebar-cloud-link-chevron"/>
        </button>
      </aside>

      <section className="workspace">
        <header className="topbar" inert={loading||undefined}><div className="mobile-brand"><Brand onShare={() => setModal({ type: 'share' })} {...refreshProps} /></div><div className="topbar-context"><span>VISÃO FINANCEIRA</span><strong>{page === 'dashboard' ? 'Visão geral' : page === 'movements' ? 'Movimentações' : page === 'accounts' ? 'Minhas contas' : page === 'investments' ? 'Investimentos' : page === 'planning' ? 'Planejamento' : page === 'banks' ? 'Bancos' : page === 'categories' ? 'Categorias' : page === 'backup' ? 'Central de dados' : 'Mais opções'}</strong></div>{page === 'dashboard' ? null : <button className="button button--primary topbar-create" onClick={openTransaction} disabled={state.accounts.length === 0}><Plus size={17} />Novo lançamento</button>}<button type="button" className="build-version" aria-label="Atualizar versão do NEXO Bank" aria-busy={refreshing} disabled={refreshProps.refreshDisabled} title={`Atualizar aplicativo · Branch: ${__ATLAS_BUILD_INFO__.branch} · Commit: ${__ATLAS_BUILD_INFO__.commit}`} onClick={refreshProps.onRefresh}>{refreshing?<span>Atualizando…</span>:<><span>{__ATLAS_BUILD_INFO__.channel}</span> v{__ATLAS_BUILD_INFO__.version}<i className="brand-commit"> · {__ATLAS_BUILD_INFO__.commit}</i></>}</button>{syncing&&!loading?<span className="atlas-inline-sync" role="status"><span aria-hidden="true"/>Sincronizando</span>:null}{cloudSign&&!loading?<button type="button" className={'icon-button nx-cloud is-'+cloudSign.tone+(syncing?' is-busy':'')} aria-label={'Nuvem: '+cloudSign.label} title={cloudSign.label} onClick={()=>setNotice('Nuvem: '+cloudSign.label+'.')}>{syncing?<RefreshCw size={20}/>:cloudSign.tone==='synced'?<CloudCheck size={20}/>:cloudSign.tone==='offline'?<CloudOff size={20}/>:<CloudUpload size={20}/>}<span className="nx-cloud-label">{syncing?'Enviando':cloudSign.tone==='synced'?'Em dia':cloudSign.tone==='offline'?'Sem internet':'Pendente'}</span></button>:null}{testMode ? <span className="device-status"><HardDrive size={16} />Modo de teste · local</span> : null}<button className="icon-button nexo-theme-toggle" type="button" onClick={toggleTheme} aria-label={dark ? 'Usar tema claro' : 'Usar tema escuro'} aria-pressed={dark}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button></header>

        {refreshError?<div className="error-banner" role="alert"><span>{refreshError}</span><button type="button" onClick={()=>setRefreshError('')}>Fechar</button></div>:null}
        {error === undefined ? null : <div className="error-banner" role="alert"><span>{error}</span><button onClick={clearError}>Fechar</button></div>}
        <div className={notice ? 'nexo-feedback' : 'sr-only'}>
          <div className="nexo-feedback-copy" role="status">{notice ? <><Info size={19} aria-hidden="true"/><span>{notice}</span></> : null}</div>
          {notice ? <button className="nexo-feedback-dismiss" type="button" aria-label="Dispensar mensagem" onClick={() => setNotice('')}><X size={18} aria-hidden="true"/></button> : null}
        </div>
        {loading ? <WorkspaceLoading /> : (
          <>
            {page === 'banks' ? <section className="page-content banks-page" aria-label="Bancos"><div className="page-heading"><div><p className="section-kicker">Instituições e conexões</p><h1>Bancos conectados</h1><p>Suas conexões financeiras em um só lugar.</p></div></div>{bankPanel ?? <p>Entre com Google para consultar seus bancos.</p>}</section> : null}
            {page === 'more' ? <section className="page-content more-page" aria-labelledby="more-title"><div className="page-heading"><div><p className="section-kicker">Seu espaço</p><h1 id="more-title">Mais opções</h1><p>Organize e proteja seus dados financeiros.</p></div></div><div className="more-menu">
              {(integration || bankPanel !== undefined) ? <button type="button" aria-label="Bancos" onClick={()=>setPage('banks')}><span className="more-menu-icon"><Landmark size={20}/></span><span><strong>Bancos conectados</strong><small>Conexões e movimentações bancárias</small></span><ChevronRight size={20}/></button> : null}
              <button type="button" aria-label="Contas" onClick={()=>setPage('accounts')}><span className="more-menu-icon"><WalletCards size={20}/></span><span><strong>Minhas contas</strong><small>Saldos, reservas e conciliação</small></span><ChevronRight size={20}/></button>
              <button type="button" aria-label="Categorias" onClick={()=>setPage('categories')}><span className="more-menu-icon"><Tags size={20}/></span><span><strong>Categorias</strong><small>Organize entradas e despesas</small></span><ChevronRight size={20}/></button>
              <button type="button" aria-label="Central de dados" onClick={()=>setPage('backup')}><span className="more-menu-icon"><Cloud size={20}/></span><span><strong>Central de dados</strong><small>Sincronização, backups e recuperação</small></span><ChevronRight size={20}/></button>
              <button type="button" onClick={()=>setPage('investments')}><span className="more-menu-icon"><TrendingUp size={20}/></span><span><strong>Investimentos</strong><small>Contas e saldos de investimento</small></span><ChevronRight size={20}/></button>
              <button type="button" onClick={()=>{setPlanningEntry({section:'overview',backup:false});setPage('planning');}}><span className="more-menu-icon"><CalendarDays size={20}/></span><span><strong>Planejamento</strong><small>Projeções e obrigações futuras</small></span><ChevronRight size={20}/></button>
              <NexoTasksLink placement="menu" />
              <button type="button" className="nexo-theme-toggle" onClick={toggleTheme}><span className="more-menu-icon">{dark?<Sun size={20}/>:<Moon size={20}/>}</span><span><strong>Aparência</strong><small>{dark?'Mudar para tema claro':'Mudar para tema escuro'}</small></span><ChevronRight size={20}/></button>
              {pushButton}
              {smallScreen?<button type="button" aria-pressed={largeText} onClick={()=>setDisplayPref('large-text',!largeText)}><span className="more-menu-icon"><ALargeSmall size={20}/></span><span><strong>Letra grande</strong><small>{largeText?'Ligada · toque para desligar':'Desligada · toque para ligar'}</small></span><ChevronRight size={20}/></button>:null}
            </div></section> : null}
            {page === 'planning' ? <PlanningView key={userId+':'+planningEntry.section+':'+planningEntry.backup+':'+(planningEntry.visit??0)} onSection={setPlanningSection} initialSection={planningEntry.section} openBackup={planningEntry.backup} {...(planningCloud?{planningCloud}:{})} state={displayState} today={today} ownerId={userId} {...(budgetSync?{budgetSync}:{})} {...(liabilitySync?{liabilitySync}:{})} {...(serverId?{serverId}:{})} connectedCardsPanel={connectedCardsPanel} connectedDebtPanel={connectedDebtPanel} onMovements={()=>setPage('movements')}/> : null}
            {page === 'dashboard' ? <Dashboard onSaveMoney={()=>setModal({type:'transaction',kind:'transfer'})} onLimits={openLimits} {...(integration || bankPanel !== undefined ? {onBanks:()=>setPage('banks')} : {})} intelligence={intelligence} automationNote={<><DueSoonCard state={displayState} records={invoiceRecords.records} today={today}/><AutomationNote result={automation} onCategories={()=>setPage('categories')}/></>} integration={integration} {...(serverId?{serverId}:{})} {...(budgetSync?{budgetSync}:{})} state={displayState} today={today} userId={userId} onAddAccount={() => setModal({ type: 'account' })} onAddTransaction={openTransaction} onNavigate={(next)=>{setReviewExpenses(false);setPage(next);}} onReviewExpenses={()=>{setReviewExpenses(true);setPage('movements');}} onFinancialAction={destination=>{setReviewExpenses(destination==='review');if(destination==='planning')setPlanningEntry({section:'forecast',backup:false});setPage(destination==='review'?'movements':destination);}} /> : null}
            {page === 'movements' ? <MovementsView onUnlinkInvoice={unlinkInvoice} onUseCategory={(ids,categoryId)=>void useGroupCategory(ids,categoryId)} onUndoBill={eventId=>{try{writeFixedBills(localStorage,classificationScope,dismissFixedBill(readFixedBills(localStorage,classificationScope),eventId));window.dispatchEvent(new Event(fixedBillsChanged));setNotice('Baixa desfeita. A conta fixa voltou a aparecer como pendente.');}catch{setNotice('Não foi possível desfazer a baixa.');}}} onUndoTransfer={eventId=>{try{writeOwnTransfers(localStorage,classificationScope,dismissOwnTransfer(readOwnTransfers(localStorage,classificationScope),eventId));window.dispatchEvent(new Event(ownTransfersChanged));setNotice('Marcação desfeita. Os dois lançamentos voltaram a contar.');}catch{setNotice('Não foi possível desfazer a marcação.');}}} invoiceStatuses={invoiceStatuses} intelligence={intelligence} onInvoice={eventId=>setModal({type:'invoice_link',eventId})} today={today} initialReview={reviewExpenses} integration={integration} state={displayState} refundError={refundState.error} onBankRefund={id=>setModal({type:'bank_refund',refundId:id})} onUnlinkRefund={id=>{if(window.confirm('Remover apenas o vínculo de estorno? Nenhum lançamento será apagado.'))void updateRefundLink(id).catch(reason=>setNotice(reason instanceof Error?reason.message:'Não foi possível desvincular.'));}} classificationError={classification.error} classificationCount={classification.scope===classificationScope?classification.rows.length:0} onExportClassification={downloadClassificationBackup} onImportClassification={importClassificationBackup} onReclassify={ids=>setModal({type:'reclassify',ids})} onAdd={openTransaction} onEdit={(event) => {const original=state.events.find(e=>e.id===event.id);if(original)setModal({type:'transaction',initial:original});}} onReverse={(event) => setModal({ type: 'reverse', event })} /> : null}
            {page === 'accounts' ? <AccountsView {...removalProps}  state={state} today={today} integration={integration} canManage={entityManagementEnabled} onAdd={() => setModal({ type: 'account' })} onEdit={(account)=>setModal({type:'edit_account',account})} onDelete={(account)=>{setDeleteFailure('');setModal({type:'delete_entity',entity:account,kind:'account'});}} onRestore={(account)=>void restoreEntity('account',account.id).catch(()=>setDeleteFailure('Não foi possível reativar a conta.'))} onReconcile={(account) => setModal({ type: 'reconcile', account })} onTransfer={() => setModal({ type: 'transaction', kind: 'transfer' })} /> : null}
            {page === 'investments' ? <AccountsView {...removalProps} state={state} today={today} ownerId={userId} serverId={serverId??'local'} {...(assetSync?{assetSync}:{})} {...(planningCloud?{planningCloud}:{})} investmentsOnly={true} integration={integration} canManage={entityManagementEnabled} onAdd={() => setModal({ type: 'account' })} onEdit={(account)=>setModal({type:'edit_account',account})} onDelete={(account)=>{setDeleteFailure('');setModal({type:'delete_entity',entity:account,kind:'account'});}} onRestore={(account)=>void restoreEntity('account',account.id).catch(()=>setDeleteFailure('Não foi possível reativar a conta.'))} onReconcile={(account) => setModal({ type: 'reconcile', account })} onTransfer={() => setModal({ type: 'transaction', kind: 'transfer' })} /> : null}
            {page === 'categories' || page === 'backup' ? <div ref={settingsTabs} className="mobile-settings-tabs"><TabMark/><button className={page === 'categories' ? 'is-active' : ''} onClick={() => setPage('categories')}>Categorias</button><button className={page === 'backup' ? 'is-active' : ''} onClick={() => setPage('backup')}>Central de dados</button></div> : null}
            {page === 'categories' ? <CategoriesView removedRows={removedRows} removalError={removedAccounts.error} onRemoveArchived={ids=>{setDeleteFailure('');setModal({type:'remove_archived_accounts',ids,kind:'category'});}} onUndoRemoval={()=>void undoListRemoval('category')} state={displayState} busy={busy} onImportLibrary={importCategoryLibrary} onReview={()=>{setReviewExpenses(true);setPage('movements');}} integration={integration} canManage={entityManagementEnabled} onAdd={() => setModal({ type: 'category' })} onEdit={(category)=>setModal({type:'edit_category',category})} onDelete={(category)=>{setDeleteFailure('');setModal({type:'delete_entity',entity:category,kind:'category'});}} onRestore={(category)=>void restoreEntity('category',category.id).catch(()=>setDeleteFailure('Não foi possível reativar a categoria.'))} /> : null}
            {page === 'backup' ? <div className="cloud-hub data-center" aria-label="Central de dados">
              <section className="cloud-hub-header" aria-labelledby="cloud-hub-heading">
                <span className="cloud-hub-symbol" aria-hidden="true"><Cloud size={23}/></span>
                <div><p className="cloud-hub-eyebrow">SEUS DADOS</p><h1 id="cloud-hub-heading">Central de dados</h1><p>Seus dados seguros e atualizados.</p></div>
              </section>
              <section className="cloud-hub-section" aria-label="Acesso à nuvem">
                <h2 className="sr-only" id="cloud-hub-sync-heading">Sincronização</h2>
                <button type="button" className="button button--secondary" onClick={()=>{setPlanningEntry({section:'goals',backup:true});setPage('planning');}}>Abrir importação de Planejamento</button>
                {sessionControls ?? <div className="cloud-hub-local"><HardDrive size={20}/><div><strong>Dados armazenados neste dispositivo</strong><p>A sincronização remota não está ativa. Você ainda pode exportar e restaurar cópias locais abaixo.</p></div></div>}
              </section>
              <section className="cloud-hub-section" aria-label="Diagnóstico do aplicativo"><DiagnosticsPanel key={userId+':'+String(serverId)} owner={userId} readState={readState} integration={integration} testMode={testMode} disabled={busy||syncing}/></section>
              {integration&&exportJson&&readCleanupProtection?<TemporaryCleanupPanel key={userId} owner={userId} context={context} readState={readState} readProtection={readCleanupProtection} execute={execute} archive={(kind,id)=>modifyEntity('delete',kind,id)} exportJson={exportJson} disabled={!entityManagementEnabled||busy||syncing}/>:null}
              <section className="cloud-hub-section cloud-hub-section--backup" aria-label="Backup e recuperação">
                <BackupView accountImportPanel={<AccountImportPanel key={userId} accounts={state.accounts} history={state.entityLifecycles??[]} userId={userId} canRestore={integration&&entityManagementEnabled} disabled={loading||busy||syncing||!entityManagementEnabled} onImport={importAccounts}/>} {...(budgetSync?{budgetSync}:{})} {...(liabilitySync?{liabilitySync}:{})} sessionManagement={sessionManagement} factoryResetPanel={factoryResetPanel} {...(seedConfiguration?{seedConfiguration}:{})} testMode={testMode} integration={integration} {...(serverId?{serverId}:{})} {...(exportJson?{exportJson}:{})} {...(importJson?{importJson}:{})} onRecover={recover} busy={busy} readState={readState} state={state} userId={userId} today={today} />
              </section>
            </div> : null}
          </>
        )}
        <AutomaticBackupPanel key={(serverId??'local')+':'+userId} owner={userId} server={serverId??'local'} visible={page==='backup'&&!loading} disabled={loading||busy||syncing||!!modal||refreshing} finance={async()=>exportJson?await exportJson():serializeLocalBackup(await readState(),userId,new Date().toISOString(),JSON.parse(localStorage.getItem(pluggyMappingKey(userId,serverId))??'{}'))} {...(budgetSync?{budget:budgetSync.exportBackup}:{})}/>
      </section>

      <nav className="bottom-nav" aria-label="Navegação móvel" inert={loading||undefined}>
        <MobileNavButton active={page === 'dashboard'} label="Início" Icon={Home} onClick={() => setPage('dashboard')} />
        <MobileNavButton active={page === 'movements'} label="Gastos" Icon={ListRestart} onClick={() => {setReviewExpenses(false);setPage('movements');}} />
        <button className="bottom-add" onClick={openTransaction} disabled={state.accounts.length === 0} aria-label="Novo lançamento"><Plus size={27} /><span>Adicionar</span></button>
        <MobileNavButton active={page === 'planning' && planningSection === 'budget'} label="Limites" Icon={Gauge} onClick={openLimits} />
        <MobileNavButton active={['more','accounts','banks','categories','backup','investments'].includes(page) || page === 'planning' && planningSection !== 'budget'} label="Mais" Icon={MoreHorizontal} onClick={() => setPage('more')} />
      </nav>

      {modal?.type === 'share' ? <ShareDialog onClose={() => setModal(undefined)} /> : null}
      {modal?.type === 'account' ? <DialogFrame title="Nova conta" onClose={() => setModal(undefined)}><AccountForm initialKind={page==='investments'?'investment':'checking'} today={today} busy={busy} onCancel={() => setModal(undefined)} onSave={saveAccount} /></DialogFrame> : null}
      {modal?.type === 'reconcile' ? <DialogFrame title="Conciliar saldo inicial" onClose={() => setModal(undefined)}><AccountReconciliationForm account={modal.account} today={today} busy={busy} onCancel={() => setModal(undefined)} onSave={saveReconciliation} /></DialogFrame> : null}
      {modal?.type === 'category' ? <DialogFrame title="Nova categoria" onClose={() => setModal(undefined)}><CategoryForm categories={state.categories.filter(row=>isEntitySelectable(state.entityLifecycles??[],userId,'category',row.id))} busy={busy} onCancel={() => setModal(undefined)} onSave={saveCategory} /></DialogFrame> : null}
      {modal?.type === 'edit_account' ? <DialogFrame title="Editar conta" onClose={()=>setModal(undefined)}><MetadataEditForm entity={modal.account} accounts={state.accounts} busy={busy} onCancel={()=>setModal(undefined)} onSave={saveMetadata}/></DialogFrame> : null}
      {modal?.type === 'edit_category' ? <DialogFrame title="Editar categoria" onClose={()=>setModal(undefined)}><MetadataEditForm entity={modal.category} categories={state.categories.filter(row=>isEntitySelectable(state.entityLifecycles??[],userId,'category',row.id))} busy={busy} onCancel={()=>setModal(undefined)} onSave={saveMetadata}/></DialogFrame> : null}
      {modal?.type==='remove_archived_accounts'?<DialogFrame title={modal.kind==="category"?"Excluir categorias arquivadas da lista":"Excluir contas arquivadas da lista"} onClose={()=>{if(!removingArchived)setModal(undefined);}}><div className="confirm-dialog"><p>Excluir {modal.ids.length} {modal.kind==='category'?'categoria(s)':'conta(s)'} da lista neste dispositivo?</p><ul>{(modal.kind==='category'?state.categories:state.accounts).filter(a=>modal.ids.includes(a.id)).map(a=><li key={a.id}>{a.name}</li>)}</ul><p className="form-note">Os registros continuarão arquivados na nuvem e deixarão de aparecer na listagem de arquivados deste dispositivo. Saldos, movimentações, vínculos e histórico serão preservados. A exclusão é local, não libera nomes para reimportação e pode ser revertida na tela correspondente.</p>{deleteFailure?<p className="form-error" role="alert">{deleteFailure}</p>:null}<footer className="dialog-actions"><button type="button" className="button button--ghost" disabled={removingArchived} onClick={()=>setModal(undefined)}>Cancelar</button><button type="button" className="button button--danger" disabled={removingArchived} onClick={()=>void confirmRemoveArchived()}>{removingArchived?'Excluindo…':'Excluir da lista'}</button></footer></div></DialogFrame>:null}
      {modal?.type === 'delete_entity' ? <DialogFrame title={integration?(modal.kind==='account'?'Arquivar conta':'Arquivar categoria'):(modal.kind==='account'?'Excluir conta':'Excluir categoria')} onClose={()=>setModal(undefined)}><div className="confirm-dialog"><p>Deseja {integration?'arquivar':'excluir'} <strong>{modal.entity.name}</strong>?</p><p className="form-note">{integration?'O registro e todo o histórico financeiro serão preservados. Ele deixará de aparecer nas opções de novos lançamentos e poderá ser reativado.':'A exclusão é permitida apenas para registros sem lançamentos, conciliações, importações vinculadas ou dependências. Caso contrário, será bloqueada para preservar o histórico financeiro.'}</p>{deleteFailure?<p className="form-error" role="alert">{deleteFailure}</p>:null}<footer className="dialog-actions"><button type="button" className="button button--ghost" onClick={()=>setModal(undefined)}>Cancelar</button><button type="button" className="button button--danger" disabled={busy} onClick={()=>void deleteEntity()}>{busy?'Excluindo…':'Confirmar exclusão'}</button></footer></div></DialogFrame> : null}
      {modal?.type === 'transaction' ? <DialogFrame title={modal.initial === undefined ? 'Novo lançamento' : 'Corrigir lançamento'} onClose={() => setModal(undefined)} wide><TransactionForm defaultKind={modal.kind ?? 'expense'} accounts={state.accounts.filter(row=>isEntitySelectable(state.entityLifecycles??[],userId,'account',row.id))} categories={state.categories.filter(row=>isEntitySelectable(state.entityLifecycles??[],userId,'category',row.id))} patternScope={(serverId??'local')+':'+userId} categoryHistory={(()=>{const active=activeEventIds(state);return displayState.events.filter(event=>active.has(event.id));})()} recurrenceRules={state.events.filter((event) => event.recurrenceJson !== undefined && event.status === 'planned')} {...(modal.initial === undefined ? {} : { initial: modal.initial })} today={today} busy={busy} onCancel={() => setModal(undefined)} onSave={saveTransaction} /></DialogFrame> : null}
      {modal?.type==='bank_refund'&&state.events.some(e=>e.id===modal.refundId)?<DialogFrame title="Vincular estorno bancário" onClose={()=>setModal(undefined)}><BankRefundForm refund={state.events.find(e=>e.id===modal.refundId)!} candidates={bankRefundCandidates(state,userId,modal.refundId,displayState.bankRefundLinks??[])} onSave={expenseId=>updateRefundLink(modal.refundId,expenseId)} onCancel={()=>setModal(undefined)}/></DialogFrame>:null}
      {modal?.type==='invoice_link'?<InvoiceLinkDialog state={displayState} owner={userId} server={serverId??'local'} today={today} eventId={modal.eventId} readState={async()=>({...await readState(),bankRefundLinks:readBankRefundLinks(localStorage,classificationScope)})} onClose={()=>setModal(undefined)} onCards={openCards} onSaved={()=>{setNotice('Pagamento vinculado à fatura manual. Saldo da obrigação atualizado, sem novo lançamento.');setModal(undefined);}}/>:null}
      {modal?.type==='apply_earlier'?<DialogFrame title="Mudar os anteriores?" onClose={()=>setModal(undefined)}><div className="stack-form"><p>{modal.ids.length===1?'Há 1 lançamento anterior igual':'Há '+modal.ids.length+' lançamentos anteriores iguais'} em outra categoria. Mudar para <strong>{state.categories.find(c=>c.id===modal.categoryId)?.name}</strong> também?</p><footer className="dialog-actions"><button type="button" className="button button--ghost" onClick={()=>setModal(undefined)}>Só este</button><button type="button" className="button button--primary" onClick={()=>void applyEarlier(modal.ids,modal.categoryId)}>{modal.ids.length===1?'Mudar também':'Mudar os '+modal.ids.length}</button></footer></div></DialogFrame>:null}
      {modal?.type==='reclassify'?<DialogFrame title="Alterar categoria" onClose={()=>setModal(undefined)}><ReclassifyForm popular={popularCategories(displayState.events)} events={displayState.events.filter(e=>modal.ids.includes(e.id))} categories={state.categories.filter(c=>isEntitySelectable(state.entityLifecycles??[],userId,'category',c.id))} onSave={saveReclassification} onCancel={()=>setModal(undefined)}/></DialogFrame>:null}
      {modal?.type === 'reverse' ? <DialogFrame title="Confirmar estorno" onClose={() => setModal(undefined)}><div className="confirm-dialog"><p>O lançamento <strong>{modal.event.description}</strong> não será apagado. Uma contrapartida inversa será adicionada para preservar o histórico.</p><div className="dialog-actions"><button className="button button--ghost" onClick={() => setModal(undefined)}>Cancelar</button><button className="button button--danger" disabled={busy} onClick={() => void confirmReverse()}>{busy ? 'Estornando…' : 'Estornar lançamento'}</button></div></div></DialogFrame> : null}
    </main>
  );
}

function Brand({onShare,onRefresh,refreshing,refreshDisabled}:{onShare:()=>void;onRefresh:()=>void;refreshing:boolean;refreshDisabled:boolean}) {
  return <div className="brand"><div className="brand-interactions"><button type="button" className="brand-share-trigger" onClick={onShare} aria-label="Compartilhar NEXO Bank" aria-haspopup="dialog" title="Compartilhar NEXO Bank"><img className="brand-mark" src={`${import.meta.env.BASE_URL}nexo-brand.svg`} alt="" aria-hidden="true"/><span className="brand-copy"><strong>NEXO Bank</strong></span></button><button type="button" className="brand-version" aria-label="Atualizar versão pela logo" aria-busy={refreshing} disabled={refreshDisabled} onClick={onRefresh} title="Buscar a versão mais recente do NEXO Bank">{refreshing?'Atualizando…':`v${__ATLAS_BUILD_INFO__.version} · ${__ATLAS_BUILD_INFO__.commit}`}</button></div></div>;
}

function MobileNavButton({ active, label, Icon, onClick }: { active: boolean; label: string; Icon: typeof Home; onClick: () => void }) {
  return <button className={active ? 'is-active' : ''} aria-current={active ? 'page' : undefined} onClick={onClick}><Icon size={21} /><span>{label}</span></button>;
}
