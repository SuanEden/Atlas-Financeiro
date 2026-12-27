import {useState} from 'react';
import {assertFinancialDataset,type LocalFinancialState} from '../domain';
import {assertPendingOperation} from '../serialization/pending-operation';
const releases=[
 ['2.0.0','Telas do celular refeitas, nova tela de entrada e acabamento de botões, abas, barras e janelas.'],['0.11.69','Polimento da marca NEXO Bank: ícone da aba, logotipo compartilhado, marca-d’água do saldo, seletores premium e título com versão.'],['0.11.68','Identidade NEXO Bank, calendário compartilhado e identificação das instituições bancárias.'],['0.11.67','NEXO UI: tokens globais, superfícies, controles e calendários.'],['0.11.54','Períodos inteligentes em português, atalhos e intervalos personalizados no dashboard e extrato.'],['0.11.53','Painel de pesquisa de movimentações: busca em destaque, filtros responsivos e limpeza integral.'],['0.11.52','Acabamento visual e CSS modular com as cores originais Noir e Daylight, sem alteração dos dados.'],['0.11.51','Atlas Glass: sistema visual unificado em azul-marinho e ciano, com escala responsiva compartilhada.'],['0.11.50','Ensaio de recuperação de todos os módulos presentes com persistência e reabertura isoladas.'],['0.11.49','Backup automático protegido nesta sessão, com três cópias e conferência de integridade.'],['0.11.48','Prévia de categorias, conexões bancárias privadas e isolamento de notificações Realtime por linha e tópico.'],['0.11.47','Consolidação I3: diagnóstico de associação e sincronização sem recarregar projeção inalterada.'],['0.11.46','Fechamento mensal ampliado, roteiro de homologação e proteção de notificações Realtime no SQL.'],['0.11.45','Diagnóstico local, histórico de versões e pacote consolidado criptografado.'],['0.11.44','Recuperação em base temporária, integridade de importações e infraestrutura bancária.'],['0.11.43','Atualização manual pelo número da versão.'],['0.11.42','Proteções do gateway Pluggy.'],['0.11.41','Laboratório I4: seleção e reversão de gerações.'],['0.11.40','Confirmação de sincronização e preflight de publicação.'],['0.11.39','Compartilhamento por QR Code.']] as const;
export function DiagnosticsPanel({owner,readState,integration,testMode,disabled}:{owner:string;readState:()=>Promise<LocalFinancialState>;integration:boolean;testMode:boolean;disabled:boolean}){
 const [result,setResult]=useState<{checked:string;accounts:number;events:number;pending:number;network:boolean;storage:string}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function check(){
  if(busy||disabled)return;
  setBusy(true);setError('');setResult(null);
  try{
   const state=await readState();
   assertFinancialDataset(state,owner);
   for(const op of state.outbox)assertPendingOperation(op,owner);
   if(new Set(state.outbox.map(op=>op.id)).size!==state.outbox.length)throw new Error('Fila duplicada');
   let storage='Estimativa indisponível';
   try{const estimate=await navigator.storage?.estimate();if(estimate?.usage!==undefined&&estimate.quota)storage=Math.round(estimate.usage/1048576)+' MiB usados de '+Math.round(estimate.quota/1048576)+' MiB (origem inteira)';}catch{/* Storage estimate optional. */}
   setResult({checked:new Date().toLocaleString('pt-BR'),accounts:state.accounts.length,events:state.events.length,pending:state.outbox.length,network:navigator.onLine!==false,storage});
  }catch{setError('Não foi possível validar a cópia local. Preserve seus backups e confira os dados antes de continuar.');}
  finally{setBusy(false);}
 }
 return <details className="budget-backup"><summary>Diagnóstico e versões</summary>
 <p className="form-note">Conferência local, somente leitura. Não comprova conectividade do servidor, autorização bancária nem integridade remota.</p>
 <p>Versão instalada: <strong>v{__ATLAS_BUILD_INFO__.version}</strong> · {__ATLAS_BUILD_INFO__.commit}</p>
 <p>Ambiente: {testMode?'Teste isolado':integration?'Integração com nuvem':'Local'}</p>
 <button type="button" className="button button--secondary" disabled={busy||disabled} onClick={()=>void check()}>{busy?'Conferindo…':'Executar diagnóstico local'}</button>
 {result?<section aria-label="Resultado do diagnóstico"><p role="status">Estrutura financeira local validada.</p><p>{result.accounts} contas · {result.events} lançamentos · {result.pending} operações na fila</p><p>Rede informada pelo navegador: {result.network?'Online':'Offline'}</p><p>Armazenamento: {result.storage}</p><small>Conferido em {result.checked}</small></section>:null}
 {error?<p role="alert">{error}</p>:null}
 <details className="budget-backup"><summary>Histórico de atualizações</summary>{releases.map(([version,description])=><div className="obligation-row" key={version}><strong>v{version}</strong><span>{description}</span></div>)}</details></details>;
}
