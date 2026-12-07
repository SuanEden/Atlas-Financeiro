# Encerramento operacional do Atlas
Versão 0.11.45 publicada (1799cce; Pages #104), com CI #366/#433. Candidato 0.11.46: relatório mensal ampliado e migração Realtime em CI. Não confundir mês encerrado no calendário com bloqueio contábil.
## Critérios que ainda dependem de homologação
1. PC e Android, mesma conta Google, sem limpar dados: conferir contas, saldos e extrato, testar nova alteração sintética em ambiente isolado, retorno da conexão e igualdade de registros.
2. Pluggy: função ativa com JWT e gate instalado; configurar secrets no painel privado de produção, sem copiar valores ao repositório; validar consulta real e item autorizado, somente então avaliar ativar atualização automática.
3. I4: exportar pacote protegido e ensaiar em base temporária; conferir todos os módulos. Substituição global requer protocolo de geração do servidor, rollback e proteção de cliente antigo. Não ativar por atalho.
4. Realtime: testar migração com simulador SQL em CI, depois homologar em staging (isolamento, perda/reconexão, falha de broadcast). Não ativar flag em produção antes de comprovar RLS e testes reais. Polling de 10 segundos permanece.
5. Supabase: manter grants existentes; revisitar advisors de SECURITY DEFINER, proteção de senhas vazadas e divergências no histórico de migrações. Nunca db push em produção sem revisão.
6. PR #29: polling/foco e importação idempotente com teste incorporados em #54, Web Locks incorporado em #55. A documentação histórica não prevalece sobre o estado vigente.
7. Backup automático: não persistir senha ou chave para simular proteção; requer escolha de armazenamento, desbloqueio e política de retenção. Cópia manual protegida já funciona.
Não declarar 0.12.0 estável antes dos critérios essenciais. Relatórios e lembretes existentes não exigem duplicação de funcionalidades.

## Atualização Realtime de homologação
Staging: função não bloqueante aplicada sob 20261207164039; política de linha/tópico sob 20261207164357. Catálogo: trigger ativo, função não executável por anon/authenticated. Teste real da RLS com mensagens sintéticas em partição histórica, duas identidades, transação revertida, zero registros remanescentes. O serviço não possui partições atuais (só novembro de 2026), portanto envio realtime.send com data atual não produziu a mensagem de teste. Não criar partição de serviço manualmente nem declarar teste WebSocket aprovado. Produção segue polling.

## Atualização 0.11.49 (candidato)
Backup automático protegido local enquanto a sessão está aberta e visível, opt-in por sessão, até três cópias, senha nunca persistida, sem chave de recuperação remota. Guardar cópias externas. Teste físico: ativar, baixar, recarregar (pausa esperada), abrir pacote protegido e ensaiar em modo isolado. O backup não é transação simultânea de todos os módulos; restauração global de produção segue bloqueada.
0.11.48: gateway atualizado e código conferido (produção v2, staging v3), PRs legados encerrados, sem credenciais reais conferidas.

## Atualização 0.11.50 (candidato)
O laboratório I4 agora reconstrói e reabre todos os módulos presentes no pacote em armazenamentos temporários, verifica conteúdo exato e ausência de autorização remota. Módulos baseados em localStorage usam adaptador em memória seguido de persistência descartável, não o localStorage ativo. A geração real não é substituída; para ativação global ainda é necessário protocolo coordenado de versões no servidor, barreira contra clientes antigos e rollback homologado. Não confundir ensaio integral com recuperação global em produção.

## Reconciliação adicional
Consulte RECONCILIACAO_ESQUEMA_20261207.md para a conferência de catálogo e os dois índices de produção. A diferença de histórico não implica incompatibilidade, mas a paridade completa de funções/políticas ainda requer revisão.

## Preparação I4 e homologação bancária (candidato)
Migração de barreira por proprietário: congelamento/aborto por operador administrativo, readiness informa bloqueio, triggers rejeitam DML antigo e novo nas tabelas privadas com proprietário, inclusive planejamento. Não existe operação de ativação; a barreira não resolve por si só o roteamento de uma nova geração ou o rollback após ativação. Não aplicar em produção antes dos testes de concorrência, inventário de cobertura e protocolo de troca de geração. O diagnóstico bancário explícito consulta item e lista de contas sem refresh/importação e não expõe IDs, saldos ou erros brutos no resultado. Requer sessão online e credenciais privadas configuradas.

### Proteção do cliente durante preparação I4
O readiness aceita recoveryFrozen somente booleano e não aceita congelamento simultâneo com envio habilitado. Uma confirmação de congelamento bloqueia a edição local, a transmissão e desmonta o workspace, incluindo módulos auxiliares; o bloqueio conhecido persiste após expiração/reabertura e se propaga via evento de armazenamento. Somente readiness verificado com recoveryFrozen=false libera esse bloqueio (servidores antigos sem campo não o liberam). O servidor continua responsável por rejeitar clientes antigos/offline que ainda desconheçam o congelamento. Nenhuma ativação global foi adicionada.

### Realtime: alternativa CDC
A documentação oficial de Postgres Changes confirma a aplicação da RLS aos INSERT/UPDATE e a exceção de DELETE. O script `ops/sql/staging_realtime_sync_heads.sql` só altera a publicação vazia (ou aceita o estado final exato), exclui DELETE/TRUNCATE e inclui exclusivamente user_id/revision de sync_heads. Não concede novos privilégios. O cliente usa Postgres Changes com JWT e filtro por proprietário, apenas em staging opt-in. Teste unitário simula evento válido, proprietário divergente, payload inválido e encerramento. Ainda é necessário testar entrega real entre dois navegadores e isolamento de outra identidade. A sincronização por polling permanece como fallback.
Fonte: https://supabase.com/docs/guides/realtime/postgres-changes

### Ensaio de troca de geração e rollback com controle concorrente
Seleção e rollback do laboratório agora exigem reconstrução e reabertura dos módulos presentes antes de atualizar o ponteiro. A seleção observada tem token de revisão; operações com token desatualizado são recusadas, inclusive encerramento do ensaio. A marca de seleção encerrada conserva token novo para prevenir ABA. O teste automatizado cobre abas concorrentes e preservação da base ativa. Nenhuma tabela financeira ou geração remota é substituída. A troca global continua condicionada a protocolo de geração em todos os caminhos de leitura/escrita e ensaio de rollback hospedado.
