## Candidato 0.11.70 — seletor de períodos premium\nBase 0.11.69 publicada e CI aprovada (95050d8). Seletor flutuante sem deslocar o layout, atalhos compactos, datas e calendário integrados somente na opção Personalizado. Regras de intervalos inclusivos e filtros preservadas; CI pendente.\n\n## Candidato 0.11.69 — polimento da marca NEXO Bank
Base oficial 0.11.68 (`49e80c1`), CI e publicação HTTPS aprovadas. Novo caminho do favicon, marca visual compartilhada e marca-d’água do saldo com símbolo NEXO, título com nome primeiro e versão/commit preservados. Seletores premium com busca e ícones integrados a 64 campos. CI do checkpoint 1a55741 aprovada; nova validação necessária para a marca-d’água. Sem alteração de URL, dados, escopo PWA, autenticação ou integrações. CI e publicação do candidato pendentes; homologação autenticada e bancária permanece pendente.

## Versão oficial 0.11.68 — identidade NEXO Bank
Base v0.11.67 integrada à main após CI aprovada. Nome público, título versionado, logo vetorial baseada na variante 1, ícones PWA, login, abertura e compartilhamento atualizados. Sem mudar escopo, identificadores de instalação ou dados. Calendário compartilhado por gráficos e filtros de período, navegação por teclado e metadados de instituição da consulta Item já autorizada, sem alterações do gateway. CI e publicação HTTPS aprovadas; seletores de data única compartilham o calendário e preservam a entrada nativa e restrições min/max. Homologação bancária real e verificação visual autenticada pendentes.

## Candidato 0.11.67 — NEXO UI, base visual
Base oficial 0.11.66 (`8d90643`). Tokens semânticos escuros, superfícies sólidas, bordas funcionais, raios, ritmo, contraste e estados de calendário. Mantém tema claro, escopo PWA, IDs e dados. CI pendente. A identidade completa NEXO Bank e unificação comportamental de datas ainda não estão concluídas.

## Candidato 0.11.65 — revisão de desempenho e resiliência
Base oficial 0.11.64, commit 557fcab. Melhoria da abertura com GIF binário único, consulta concorrente bancária compartilhada por época de sessão, redução da leitura redundante do feed sem pendências, agrupamento iterativo do histórico, prévia da limpeza mais segura e recuperação I3 para pendências que não podem ser importadas. Nenhuma migração, credencial ou lançamento real alterado. CI pendente; consulta real Pluggy e recuperação integral I4 ainda exigem homologação.

## Candidato 0.11.58 — consolidação de gestão
0.11.57 integrada pelo PR #67 (032e926), CI do PR aprovada. Este candidato reúne rateio desigual explícito, vínculo retroativo de anotações sem duplicar caixa, classe/liquidez/vencimento por posição, alocação por classe, patrimônio líquido declarado com histórico por data, indicadores de gestão e orçamento sem dupla contagem. Reutiliza CSS existente e módulos de planejamento e carteira com backup. A nova migração preserva campos opcionais dos ativos e bloqueia perda de datas patrimoniais por cliente antigo; aplicar e verificar staging antes da produção e da publicação. Não inventa dados, não soma posição por ativo ao saldo, não automatiza importação bancária, não ativa restauração global. CI pendente. Homologação real, auditoria final visual e verificação de recuperação ativa continuam condicionadas aos critérios de segurança documentados.

## Candidato 0.11.57 — rateio e vínculos no planejamento
0.11.56 integrada pelo PR #66 (c41c9de), CI do PR aprovada, Pages #114 e CI main #463 em verificação. Amplia controle compartilhado existente: rateio igual opt-in da parte de terceiros com centavos exatos, vínculo opcional a despesa integral liquidada e contribuição a receita classificada como reembolso, conferência de vínculos ativos, detecção de reutilização em todo o plano e referências ausentes no ensaio de recuperação. Anotações não mudam o livro-caixa; o plano existente continua com backup e CAS. Não automatiza rateio desigual, vinculação retroativa de anotações antigas ou homologação real da nuvem. CI pendente.

## Candidato 0.11.56 — visão de reembolsos por caixa
0.11.55 integrada pelo PR #65 (1609d20), Pages #113 e CI main #461 aprovados. Novo candidato separa receitas explicitamente categorizadas na raiz Reembolsos e subcategorias, preserva total de caixa, distingue devoluções de outras receitas e apresenta saídas líquidas no fechamento mensal. Considera liquidações no período e estornos, sem inferência por descrição, sem alterar registros e sem vínculo individual. Biblioteca acrescenta Despesas compartilhadas sem trocar chaves anteriores. Relatório JSON inclui os novos totais; CSV anterior preservado. CI pendente. Rateio por pessoa, saldo individual a receber e vínculo persistente permanecem pendentes, assim como homologação real e recuperação ativa.

## Candidato 0.11.55 — sugestões consistentes e retorno agregado
Versão 0.11.54 integrada pelo PR #64, commit 4485597, Pages #112 e CI main #458 aprovados. Candidato #65: formulário de novo lançamento sugere categoria pelo histórico confirmado ativo, por descrição normalizada exata; fila de revisão usa mesmo critério de ambiguidade e não aprende com previsões, reembolsos ou Pix. Sem classificação automática nem alteração de dados. Carteira apresenta retorno agregado não realizado, sem somar posições ao saldo. Roteiro de uso e pendências em ENCERRAMENTO_FUNCIONAL.md. CI do candidato pendente. Restauração ativa, homologação física/bancária, reembolsos vinculados e metadados de investimentos ainda não concluídos.

## Candidato 0.11.54 — períodos inteligentes
Modelo 3 aprovado: componente compartilhado em português, atalhos de mês atual/anterior, 3/6 meses e ano completos, datas personalizadas inclusivas e validadas. Consulta e resultado realizado compartilham intervalo de liquidação; extrato filtra competência e permite todos os períodos. Gráficos e previsão mantêm âncora mensal (último mês do intervalo); orçamento e segurança de gasto atual preservados. Sem alteração de registros. Branch baseada na correção 0.11.53, cuja publicação precisa ser consolidada. CI pendente.

## Candidato 0.11.53 — painel premium de movimentações
Modelo 2 aprovado pelo proprietário: busca em largura integral, título e descrição, filtros abaixo e botão Limpar. Paleta e tokens originais. Mantém filtros e reset individual de mês; limpeza integral inclui grupo de revisão e paginação. Teste sintético de busca, filtros combinados, reset e layout em temas e larguras diferentes. CI pendente.

## Candidato 0.11.52 — acabamento CSS com identidade Atlas
Correção explícita do escopo pelo proprietário: preservar as cores originais Noir/Daylight/Midnight e aproveitar o estilo/qualidade do HTML, sem copiar sua paleta. Restauração das cores de abertura, manifesto e scrollbar, organização em tokens/componentes e aprimoramento de foco, campos, estados de interação, superfícies e transições leves; manter regressões de responsividade e dados. CI pendente.

## Candidato 0.11.51 — Atlas Glass
Padronização visual transversal a partir da referência HTML de registro de chamados: tokens de cor claro/escuro, superfícies, controles, tipografia, raios, ritmo, navegação, dashboards, bancos, planejamento, investimentos, categorias, Nexos, central de dados, diálogos, abertura e scrollbar. Arte original preservada; sem alteração do domínio, armazenamento, sincronização ou segurança. Sem CDN de fontes nem scripts. CI e revisão visual ainda pendentes; publicar somente após validação.

---

## Candidato 0.11.50 — recuperação integral em laboratório e preparação I4
Ensaio I4 grava/reabre os módulos presentes: livro-caixa I2/I3, obrigações e orçamento sincronizado nos respectivos armazenamentos descartáveis, planejamento com revisão exata e sem autorizações de nuvem, e chaves de orçamento local/conciliação/carteira/vínculos de cartões em IndexedDB temporário após executar importadores reais contra armazenamento isolado. Compara conteúdo exato e elimina apenas as bases descartáveis. Não troca a geração ativa nem escreve no Supabase; recuperação global ativa segue bloqueada. 0.11.49 integrada em c9dc390, CI #373/#444 aprovadas. Testes incluem módulos não vazios e ausência de mutação ativa. Nova migração propõe barreira de escrita por proprietário, incluindo DML de clientes antigos e planejamento; somente administrador pode preparar/abortar, sem ativar dados. SQL e concorrência hospedada ainda requerem homologação. Bancos: diagnóstico explícito somente em leitura, sem importar ou atualizar instituição. Pages #108 aprovou 0.11.49. Reconciliação pontual: dois índices FK ausentes em produção foram adicionados e verificados em 20261207191350; 20 tabelas operacionais correspondentes com nomes/tipos/nulabilidade e estados RLS iguais. Histórico 18 produção/22 staging ainda distinto.

---

## Candidato 0.11.49 — backup automático local protegido
Cofre IndexedDB com até três pacotes criptografados, primeira cópia imediata após consentimento, novas cópias a cada 24h com Atlas aberto/visível e livre de operações, senha somente em memória da sessão, Web Locks e transação de retenção após verificação de conteúdo. Não promete backup quando o app está fechado, não envia à nuvem, não ativa restauração global. Testes sintéticos e de navegador. Corrigida a estrutura do painel persistente para preservar um único seletor da Central de dados. Auditoria adicional registrada no PR #59: RPCs de planejamento/refresh recusam identidade sintética não autorizada nos dois ambientes; orçamento sincronizado ausente em staging reconciliado pela migração 20261207190500, RLS e testes negativos confirmados; histórico 22 staging/17 produção. 0.11.48 publicada em daee278, CI #371/#441 e Pages #107 aprovadas. Gateway atualizado em staging v3/produção v2, conferido byte a byte, JWT obrigatório, sem autorizar refresh. PRs #36/#38 encerrados: 17/17 legados consolidados. Homologação física e bancária continua pendente.

---

## Candidato 0.11.48 — últimos PRs legados
Biblioteca de categorias com prévia de itens existentes/ausentes, verificação de duplicidade e confirmação. Conexões bancárias descobertas pelo gateway após autorização do proprietário, sem IDs fixos no cliente, script de diagnóstico ou adaptador Node. Nomes opcionais configurados privadamente no servidor. A publicação do gateway atualizado deve preceder a do cliente; homologação bancária real permanece pendente. Realtime: staging recebeu patch não bloqueante 20261207164039 e política por tópico/linha 20261207164357. Teste SQL real com duas identidades sintéticas em transação revertida, usando partição histórica, passou; zero registros sintéticos restantes. A partição atual de Realtime não existe em staging, portanto envio WebSocket real não homologado. Não ativar Realtime em produção. 10 PRs antigos encerrados; #36/#38 ainda em revisão. Base 0.11.47 integrada em f691553.

---

## Candidato 0.11.47 — consolidação I3
Diagnóstico de associação com proteção de leituras obsoletas e opções condicionadas ao estado local; erros de sincronização sanitizados por etapa; redução de republicação de projeções inalteradas sem reduzir polling. Testes de não-regressão, proteção contra segundo bootstrap e divergência de origem. Consolidação por diferença documentada. Base 0.11.46 integrada em bfeec9d. Não altera produção SQL nem registros financeiros.

---

## Candidato 0.11.46 — fechamento mensal e preparação Realtime
Relatório mensal existente ampliado com saldo contábil reconstruído na data de corte, cobertura de conciliação, investimentos/aportes/resgates e exportação JSON de centavos exatos. Sem bloqueio de mês ou escrita financeira. Notificações de vencimento e exportação de calendário já existentes. Migração Realtime recuperada do PR #28 e adaptada para falha não bloquear recibos, com teste SQL de infraestrutura simulada; não aplicada a ambientes hospedados. Roteiro final e limites em HOMOLOGACAO_FINAL_20261207.md. Base 0.11.45 publicada (1799cce, Pages #104). PR #29 incorporado por diferença em #54 e #55.

---

## Candidato 0.11.45 — consolidação final e proteção de cópias
Recuperação I3 exige Web Locks no navegador, preservando os dados quando a coordenação entre abas não está disponível. Extrato usa pesquisa diferida, índices locais e visualização incremental de 80 movimentos sem truncar o conjunto de dados; recuperação do PR #32. Testes de navegador verificam exportação criptografada, recusa de senha incorreta e abertura do arquivo.
Diagnóstico somente leitura da estrutura financeira e fila local, indicação de rede do navegador e armazenamento; histórico de versões na Central de dados. Pacote consolidado com exportação/importação criptografada AES-256-GCM/PBKDF2-SHA256 600 mil iterações, senha nunca persistida, validação de proprietário e servidor antes de disponibilizar módulos. Não automatiza backup sem senha, não substitui a base ativa. Base 0.11.44 publicada (3e150f9, Pages #103 e CI #431 aprovadas). Pendências: homologação real PC/Android/Pluggy, I4 global, Realtime produção e revisão PRs/migrações. Sem alteração remota de dados.

---

## Candidato 0.11.44 — prontidão operacional
Recuperada também a proteção do PR #29 contra colisão de IDs dentro da importação, na fila e em recibos confirmados, incluindo cobertura de associação. 
Gateway Pluggy publicado no Supabase de produção como função ativa v1 com JWT obrigatório; código conferido byte a byte com main. Secrets privados ainda não confirmados e não houve consulta bancária real. Migração de trava distribuída recuperada do PR #38 para CI e teste SQL sintético (aplicada em produção em 20261207154002; RLS e negação de acesso anônimo verificadas, zero itens autorizados e zero claims). Cliente Realtime privado opt-in exclusivamente staging, sem trocar polling de 10 s; produção não habilitada. Laboratório I4 reconstrói livro-caixa em IndexedDB temporário, reabre e compara registros, recibos/pendências e projeção, removendo somente a base temporária ao terminar. Módulos auxiliares seguem validação do pacote; substituição global continua bloqueada. [Roteiro e inventário](OPERACAO_20261207.md). Base oficial 0.11.43 homologada pelo usuário (9332a15).

---

## Candidato 0.11.43 — atualização manual pela versão
A versão exibida na barra superior e abaixo da logo no desktop tornou-se botão de atualização. Solicita HTML pela rede sem cache e navega à base oficial com parâmetro único, mantendo o modo atual e sem repetir callback OAuth; o worker obtém precache renovado sem forçar ativação em outras abas. Preserva IndexedDB, localStorage, sessão e pendências gravadas; impede ação enquanto o workspace está ocupado. Sem rede, não navega. Logo continua abrindo compartilhamento. Testes de navegador cobrem preservação do ambiente de teste e falha offline. Base 0.11.42 (4d358e4), gateway Pluggy ainda depende de configuração/deploy.

---

## Candidato 0.11.42 — 07/12/2026
Gateway Pluggy para Pages revisado em código: autorização do dono e acesso ativo, allowlist por ambiente, claim distribuído obrigatório para refresh opt-in e testes com transporte simulado. Consulta de catálogo confirma função existente apenas em staging; produção sem função e sem RPC de claim. Configuração e deploy dependem de homologação e secrets privados. [Procedimento](PLUGGY_HOMOLOGACAO_20261207.md). A versão 0.11.41 foi integrada pelo PR #51 (86f9ee7); PRs #13, #30 e #2 encerrados com evidências, além do #27 anterior. Não houve acesso bancário ou alteração no banco hospedado.

---

## Candidato 0.11.41 — 07/12/2026
Laboratório I4: seleção e reversão atômicas de gerações isoladas, proteção contra remoção de gerações selecionadas, cálculo exato do saldo e referências de planejamento ausentes. Ambiente de teste pode ensaiar seu próprio pacote; retorno à base Pages corrigido. Roteiro [HOMOLOGACAO_20261207.md](HOMOLOGACAO_20261207.md). Não é restauração global da base ativa, não altera produção. Base 0.11.40 (699ba37).

---

## Candidato 0.11.40 — 07/12/2026
Consolidação inicial dos 17 PRs por diferença, documentada em [CONSOLIDACAO_PR_20261207.md](CONSOLIDACAO_PR_20261207.md). Confirmação de sincronização depende de sucesso do motor, associação, sessão e ausência de operações não resolvidas; estado invalidado em alterações e falhas, aviso de rede. Preflight adaptado ao GitHub Pages e ambientes separados. Auditoria Supabase somente leitura. I4, Realtime, gate Pluggy e homologação física permanecem abertos. Base oficial 0.11.39 (500e53e). Sem modificação no banco hospedado.

---

## Candidato 0.11.39 — 07/12/2026
Ajuste solicitado: remover o indicador de modo local/nuvem da barra superior (preservado o aviso de ambiente de teste e a Central de dados). Logo Atlas abre diálogo de compartilhamento inspirado no Nexo Tasks, URL oficial fixa, QR vetorial local sem serviços externos, cópia com fallback, tema e teclado. Sem mudanças financeiras. Base 0.11.38 integrada em 4462650.

---

## Candidato 0.11.38 — 07/12/2026
Barra de rolagem nativa da janela e áreas internas com cores coerentes com os temas claro e escuro, largura fina, fallback WebKit arredondado e respeito ao modo de alto contraste. Sem alterações em dados ou cálculos. A versão 0.11.37 foi integrada à main (88d69ab) após CI aprovada.

---

## Candidato 0.11.37 — 07/12/2026
Revisão solicitada pelo usuário: dashboard de largura integral, sem grade principal de duas colunas, e consulta local de liquidações por descrição, categoria, conta e mês. Preservados planejamento unificado, gráfico personalizável e cálculos existentes. Consulta interpreta termos básicos, não utiliza IA nem envia dados. Versão oficial 0.11.36 confirmada via Pages 47812999495.

---

## Revisão de navegação 0.11.36 — 07/12/2026
Por decisão do usuário, Planejamento unificado em quatro grupos com subabas; removidas as páginas redundantes Nexos e Plano pessoal; Nexo Tasks permanece externo. Alertas financeiros passam ao dashboard. Os históricos de metas e anotações são exibidos na mesma seção sem fusão ou migração de dados. Importação do planejamento acessível pela Central de dados. Novo commit exige CI completa antes de promover.

---

## Incremento candidato 0.11.36 — 07/12/2026
Dashboard desktop em duas colunas a partir de 1200 px, preservando indicadores e estúdio de gráficos; Nexos gera prioridades de ação a partir do livro-caixa, sem replicar informações ao Nexo Tasks. O repositório Nexo Tasks usa Apps Script com acesso MYSELF, sem API pública autenticada disponível. Não flexibilizar acesso; integração remota requer contrato de autenticação próprio.

A versão 0.11.35 foi integrada na main via PR #45 (f35f6a0), após CI aprovada. Publicação acionada. I4: ensaio de orçamentos, referências ausentes reportadas e gerações isoladas com verificação de integridade, limite de três cópias, leitura e remoção explícitas. Sem troca de geração ativa ou sincronização de candidatos. A troca de geração global e homologação física continuam abertas.

---

## Incremento candidato 0.11.35 — 07/12/2026

PR #45: categorias com catálogo ampliado, filtros e sugestões explícitas; área Nexos com atalhos funcionais para revisão, planejamento, contas e central de dados; pacote de recuperação v2 com plano pessoal e ensaio de integridade sem tocar na base ativa; melhorias pontuais de layout desktop. O Nexo Tasks continua externo (sem API de tarefas ou compartilhamento de dados). O ensaio não valida orçamentos integralmente, não ativa gerações e não substitui restauração atômica I4. Sem alteração em produção.

A versão 0.11.34 foi integrada pelo PR #44, commit 5458037, e publicada com sucesso (Pages 47802984448, validação main 47802984866). Migração de produção 20261207104317, contagens preservadas (258 eventos, 258 liquidações, 259 postings). As revisões de segurança e homologação física continuam pendentes.

---

## Incremento em validação — 07/12/2026

Candidato v0.11.34: PR #44, branch `codex/atlas-personal-planning-20261204`. O commit anterior `a5a7f8c` foi aprovado em 455 testes unitários, 70 de navegador e 3 PWA; 5 testes ignorados. O contrato do planejamento foi reforçado para rejeitar coleções obrigatórias ausentes e limitar o tamanho JSON não comprimido; ensaio transacional em staging confirmou rejeição e CAS, com rollback. A alteração foi aplicada ao staging, registro `20261207103539` (`atlas_planning_contract_hardening_20261207`). A inspeção posterior confirmou o contrato reforçado, zero documentos e zero usuários sintéticos remanescentes. O arquivo SQL no Git permanece com nome anterior, exigindo reconciliação controlada do histórico antes de db push. As RPCs SECURITY DEFINER do planejamento continuam sujeitas à revisão.

**Bloqueio de publicação:** o acesso administrativo ao Supabase de produção retornou PostgreSQL 28P01 (password authentication failed). Não houve modificação em produção, nem tentativa de redefinir credenciais. A versão oficial permanece 0.11.33. Antes de promover, confirmar acesso, revisar migração e seu histórico remoto, validar o contrato SQL e a ausência de alterações financeiras, concluir a nova CI e verificar GitHub Pages.

---

## Estado verificado em 04/12/2026 — versão 0.11.33

A referência oficial é o commit `14f2bfd` da `main`. O PR #43 foi integrado e publicado no GitHub Pages; a etapa de publicação e a verificação HTTPS pública concluíram com sucesso. O PR #41 foi encerrado como substituído.

**Entregas da versão:** configurações de cartões (nome, limite, fechamento, vencimento e arquivamento) agora são registros append-only no histórico de obrigações e podem sincronizar pelos RPCs v2. Compras novas preservam o dia de vencimento escolhido; compras antigas mantêm a regra original. As RPCs legadas falham com `CLIENT_UPDATE_REQUIRED` quando o novo tipo de registro passa a existir, evitando que clientes antigos interpretem ou sobrescrevam dados desconhecidos. Também permanecem na versão oficial dashboard, contas, categorias, movimentações, orçamentos, metas, dívidas, conciliação bancária, integração Pluggy, posições de investimento, vínculos de pagamento de cartões, backup e recuperação.

**Pendências que impedem declarar o projeto concluído:**
- Restauração completa I4, com gerações e troca atômica da base.
- Homologação física em PC e Android: modo offline, reconexão, conflitos, sincronização entre dois aparelhos e recuperação em segundo dispositivo.
- Módulo de planejamento pessoal avançado do PR #39 ainda não foi incorporado. Os PRs #35–#39 estão desatualizados/conflitantes e devem ser consolidados por diferença, nunca mesclados cegamente.
- A área Nexos ainda precisa evoluir de link externo para uma experiência funcional integrada.
- A integração Pluggy precisa de homologação ponta a ponta com conexão autorizada e dados de teste isolados; não há autorização para pagamentos ou movimentações bancárias.
- Proteção contra senhas vazadas está desativada. No staging, três RPCs SECURITY DEFINER estão expostas a authenticated; as funções foram desenhadas com verificação de usuário/conta e search_path fixo, mas precisam de revisão individual. Não revogar permissões sem validar o fluxo.
- Os timestamps de migrações remotas diferem entre staging e produção e dos nomes locais. Não executar `supabase db push` automático até reconciliar a linha do tempo por procedimento controlado.

**Proteção de produção:** o banco de produção contém dados financeiros reais e está com a escrita habilitada. Não usar produção para fixtures, testes destrutivos ou migrações experimentais. As migrações deste incremento foram aditivas; os registros financeiros existentes foram preservados e nenhum lançamento, pagamento, conta ou saldo foi alterado.

**Rastreabilidade das migrações remotas:** `atlas_card_settings_history_20261204`: staging `20261204194104`, produção `20261204194314`; `atlas_liability_client_compatibility_20261204`: staging `20261204195030`, produção `20261204195041`; `atlas_card_settings_positive_limit_20261204`: staging `20261204200218`, produção `20261204200221`. Os arquivos SQL estão no Git, mas seus timestamps locais não coincidem com os registros remotos. Não alterei manualmente `supabase_migrations.schema_migrations`.

**Regra operacional:** preservar os dados locais e remotos, desenvolver em branch, testar em staging com dados sintéticos, revisar os diffs e promover somente após validação automatizada e homologação. Não declarar sincronização física, restauração I4 ou integração bancária real como concluídas sem evidência.

---

## VM recuperada e compatibilidade local reforçada — 28/10/2026

Recuperado HEAD remoto `2b7d87f`, sem commit posterior nessa consulta; checkpoint de retomada `0ab5c86` com push confirmado. [Inventário](RETOMADA_2026_10_28.md). Leituras: ativo/Free, único usuário/Google/autorização, três migrações, onze tabelas RLS, nove privadas vazias, gate false, cadastro fechado/Google exclusivo e HTTP somente api. Cliente recusa metadados/envelopes desconhecidos ou divergentes sem envio/descarte; legados conhecidos preservados e paginação fixada. **252/1 ignorado, 24 navegador/3 PWA**, mais **30 testes nativos conjuntos** aprovados. [Evidências e ações futuras](COMPATIBILIDADE_I3.md). Sem mutação/publicação remota. Login anterior comprovado; escrita hospedada e aparelhos físicos não. Arquivamento, recuperação após perda total I3 e demais critérios continuam abertos; envio bloqueado.

## Cópia e retomada operacional ensaiadas localmente — 27/10/2026

Doze testes de cópia consistente/retomada preservam pendências, recibos, conflitos e origem; exportador agora recusa servidor divergente do namespace. Downloads reais iguais após logout/reentrada sintéticos em Edge desktop/celular. Sete testes recuperam dump administrativo em outro PostgreSQL temporário, com comparação integral, saldos, RLS, replay e rollback. [Resultado e procedimento](PROTECAO_OPERACIONAL_I3.md). Check app **223/1 ignorado, 24 navegador/3 PWA**. Sem importador JSON I3, restauração completa I4 ou ensaio hospedado. SELECT final: conta/Google/acesso únicos, gate false e nove tabelas privadas vazias. I3 incompleto; versões/arquivamento, recuperação após perda total e provas físicas seguem abertas. Nenhuma mudança remota/publicação/custo.

## Gateway local assinado e isolamento HTTP validados — 27/10/2026

Conferência real pessoal já registrada e inventário remoto intacto. Acrescentado PostgREST oficial 16.5, com digest fixado, a bancos nativos temporários locais. **10 testes de concorrência +13 de gateway passaram**, em execuções documentadas; assinatura/expiração/audiência, autorização/revogação, perfis privados, escrita/replay/rollback e isolamento exercitados com dados sintéticos locais. [Resultado e limites](GATEWAY_LOCAL_I3.md). Não houve dado, credencial ou alteração no projeto hospedado, que permanece com gate false. Processos próprios encerrados, servidor pessoal preservado. Recuperação operacional, versões/arquivamento e ensaios físicos seguem pendentes; não associar dados pessoais/publicar ou declarar I3 concluído.

## Conferência das três rotas com sessão pessoal concluída — 27/10/2026

Usuário informou os quatro resultados esperados e conclusão sem associação: Google verificado, envio bloqueado, pull vazio e apply inválida recusada. SELECT posterior preserva usuário/UUID/Google/autorização únicos, gate false e nove tabelas privadas vazias. [Resultado e limites](CONFERENCIA_AUTENTICADA_I3.md). Não repetir o clique ou coletar tokens. Escrita bem-sucedida, associação, casos restantes de sessão/isolamento, proteção operacional e dois aparelhos não estão aprovados; I3 incompleto. Continuar as provas locais independentes sob a autorização vigente, sem abrir escrita remota/publicar.

## Recarga após protocolo relatada; conferência autenticada preparada — 27/10/2026

Usuário informou novamente login verificado/envio aguardando liberação após recarga. Relato de tela, sem captura de tráfego ou comprovação de todos os controles. Leitura confirmou mesmo usuário/autorização, gate false e nove tabelas privadas vazias. [Tela local de conferência](CONFERENCIA_AUTENTICADA_I3.md) preparada para testar readiness/pull/recusa de apply usando o SDK e a sessão pessoal, sem extrair tokens ou construir comando válido. Dez unitários e QA Edge desktop/celular com respostas sintéticas aprovados; execução pessoal ainda pendente. Nenhuma nova alteração remota ou abertura financeira.

## Protocolo remoto instalado e verificado, sem abertura financeira — 27/10/2026

Usuário autorizou prosseguir e executar o necessário em resposta à segunda migração. Protocolo aplicado (versão remota `20261027163903`), seguido de índice de apoio da FK (`20261027164301`); sem nova conta, serviço, pagamento ou publicação. Onze tabelas com RLS, três RPCs invoker, gate false e nove tabelas privadas vazias; mesmo usuário/Google/autorização. **24 verificações SQL hospedadas aprovadas**, com papéis reais/identidades simuladas, negativas HTTP e advisors conferidos. **10 testes nativos e check completo 201/1 ignorado +24 navegador/+3 PWA aprovados**. [Resultado, mapeamento e limites](RESULTADO_PROTOCOLO_REMOTO_I3.md). Não reaplicar migrações ou pedir aprovação repetida; associação/escrita continuam bloqueadas. Próxima conferência pessoal: recarregar a tela local, mantendo login verificado/envio aguardando liberação. I3 incompleto.

## Recarga/reentrada, conta negativa e concorrência local — 27/10/2026

Usuário confirmou F5 bloqueado e nova entrada na mesma conta; outra conta em teste foi recusada. Leituras preservam usuário/UUID/autorização únicos, uma identidade Google e tabelas financeiras vazias. Logs agregados mostram cadastro fechado na tentativa. Ferramenta local Windows PostgreSQL 17.10, isolada de app/servidor, passou **10 testes com conexões independentes**; clusters próprios encerrados. [Evidências e limites](CONCORRENCIA_E_ACESSO_I3.md). Próxima alteração concreta preparada: [aplicar somente segunda migração mantendo escrita false](PROTOCOLO_REMOTO_I3.md), ainda aguardando aprovação específica. Nenhuma migração, abertura financeira, serviço pago ou publicação remota nesta etapa.

## Saída local exibiu bloqueio; recarga e reentrada pendentes — 27/10/2026

Usuário informou pedido de entrada Google e aviso de acesso local bloqueado/pendências preservadas. Relato confirma o bloqueio visual após saída; não comprova recarga, nova entrada ou invalidação de JWT. [Evidência e continuidade](RESULTADO_PRIMEIRO_LOGIN_I3.md). Próximo passo: F5, confirmar bloqueio persistente e entrar novamente com a mesma conta. Não repetir saída já relatada nem associar base/abrir escrita. Sem nova inspeção ou alteração remota nesta atualização.

## Primeiro login Google real confirmado — 27/10/2026

Usuário relatou login verificado/envio aguardando liberação. SELECTs confirmaram um único usuário, mesmo UUID pré-cadastrado, conta confirmada, login registrado e identidade Google vinculada ao UUID esperado; autorização ativa preservada. Sete tabelas privadas vazias, RLS e bloqueio DML preservados. Cadastro fechado, somente Google habilitado, API restrita e anônimo negado. [Resultado e limites](RESULTADO_PRIMEIRO_LOGIN_I3.md). Associação ainda não realizada; não abrir escrita para ultrapassar a mensagem de associação. Próximo teste pessoal: sair/bloquear, recarregar e entrar novamente com a mesma conta, seguido de conferência por leitura. Protocolo posterior, testes negativos reais e dois aparelhos continuam pendentes.

## Google habilitado; primeiro login preparado — 27/10/2026

Após PRONTO do usuário, GET confirmou somente Google habilitado e cadastro fechado. Projeto ativo/Free, UUID/autorização única preservados, nenhum login/identidade Google ainda; oito tabelas com RLS, sem DML de cliente e sete tabelas privadas vazias. Readiness continua com escrita financeira falsa; HTTP privado/anônimo bloqueado. [Evidência e próximo teste](PRIMEIRO_LOGIN_GOOGLE_I3.md). Servidor local preparado em loopback com integration somente no processo e chave publicável, sem `.env` real/publicação ou mudança do padrão disabled. QA Edge desktop/celular aprovada; clique OAuth interceptado localmente, sem login remoto. Próxima ação para aprovação: primeiro login pessoal que vincule Google ao usuário existente, preservando UUID e bloqueio financeiro.

## Ativação somente Google autorizada, salvamento pendente — 27/10/2026

Usuário autorizou a proposta específica com `vamos`; não pedir novamente. Prévia por leituras: projeto ativo/Free, cadastro fechado, Google e todos os métodos retornados ainda desligados, autorização única exata, zero login/identidade Google e sete tabelas privadas vazias. [Roteiro completo e limites](ROTEIRO_GOOGLE_OAUTH_I3.md). Conector não configura o provedor: usuário deve preencher credenciais diretamente no painel e salvar; nenhuma ativação ou login comprovados ainda. Cadastro, métodos extras e escrita financeira permanecem desligados; aplicativo remoto disabled, sem `.env` real/publicação/protocolo posterior.

## Data API restrita conferida — 27/10/2026

Após salvamento relatado pelo usuário, leituras HTTP confirmaram somente `api` exposto. Perfis privados, `public` e `graphql_public` recusados com 406/PGRST106; POST anônimo de readiness negado com 401/42501. Projeto ativo/Free, autorização única exata e oito tabelas com RLS preservados; sete tabelas privadas vazias. Cadastro e todos os métodos retornados continuam desligados; readiness por SQL com identidade simulada mantém escrita financeira falsa. [Evidência e limites](VERIFICACAO_DATA_API_I3.md). Próxima proposta preparada: habilitar somente Google com cliente existente, mediante autorização específica; Google e aplicativo remoto continuam desligados. Sem nova migração, publicação ou custo habilitado pelo agente.

## Fundação privada e autorização única aplicadas — 27/10/2026

Após autorização específica, projeto existente ativo/Free e UUID privado exato reconfirmados, com identidade Email correspondente. Primeira fundação aplicada (versão remota `20261027152920`, conteúdo do arquivo local `20261026164923`), e uma autorização ativa criada para a conta pré-cadastrada. Oito tabelas com RLS, sem DML financeiro ao cliente; sete tabelas privadas vazias. Doze verificações no banco hospedado aprovadas com papéis reais/claims simulados; HTTP privado recusado com 406/PGRST106. Google, cadastro e escrita financeira continuam desligados, protocolo posterior ausente, sem publicação ou recurso pago. [Resultado e limites](RESULTADO_FUNDACAO_REMOTA_I3.md). Próxima configuração proposta: expor somente `api` na Data API, mediante aprovação própria; atualmente expostos `public, graphql_public`. I3 incompleto.

## Recuperação e revisão do backend — 27/10/2026

Recuperado HEAD remoto `40e31a6`, worktree inicialmente limpo. Leituras atuais: projeto existente ativo/Free, 1 usuário confirmado sem login e uma identidade Email; nenhum schema Atlas ou migração remota. Logo, autorização financeira ainda não existe. Cadastro público e todos os métodos retornados continuam desligados. Os endereços anteriores foram aceitos pelo usuário; captura não disponível. [Procedimento concreto preparado](AUTORIZACAO_BACKEND_I3.md): somente primeira migração privada e autorização do UUID pré-cadastrado, com escrita financeira bloqueada, aguardando aprovação específica. Nenhuma alteração remota executada. Base local revalidada e 10 testes do novo procedimento aprovados; I3 incompleto.

## Continuidade solicitada sem troca de segredo — 27/10/2026

Usuário recusou expressamente a troca recomendada e pediu o próximo passo; não presumir revogação nem repetir essa exigência. Orientar URLs locais de retorno no Supabase existente, sem salvamento comprovado ainda. GET atual confirma cadastro fechado e Google/Email/anônimo desligados. [Decisão, valores e limites](CONFIGURACAO_EXTERNA_I3.md). Ativação ainda requer revisão técnica de autorização da conta/backend e autorização remota específica; código e I3 incompleto preservados, nenhum segredo transcrito.

## Cliente OAuth criado; segredo exposto a substituir — 27/10/2026

Captura do usuário confirma criação de cliente Google e inclui segredo ativo; valor/identificadores/imagem não foram transcritos ou versionados. Próxima ação é substituir o segredo no mesmo cliente e desativar o anterior pela interface, com novo valor guardado privadamente, sem chat/captura. Rotação não executada ou confirmada. [Procedimento e evidência](CONFIGURACAO_EXTERNA_I3.md). Supabase por leitura continua ativo, cadastro fechado e métodos retornados desligados; um usuário confirmado, nenhuma identidade Google. Autorização do UUID/backend e integração permanecem pendentes; I3 incompleto.

## Google sem conta de faturamento vinculada — 27/10/2026

Usuário relatou mensagem explícita do painel: projeto Google não tem conta de faturamento. Confirmação por relato, sem API independente; não comprova ausência de cartões na conta nem gratuidade permanente de recursos futuros. Próxima etapa é abrir Google Auth Platform e conferir formulário antes de salvar configuração OAuth. [Registro vigente](CONFIGURACAO_EXTERNA_I3.md). Sem trial/serviço pago pelo agente; Supabase e pré-cadastro preservados, Google login pendente e I3 incompleto.

## Projeto Google criado pelo usuário — 27/10/2026

Captura confirma projeto Google `Atlas Financeiro` correspondente ao formulário preparado, em Nenhuma organização, criado pelo usuário após orientação condicionada à autorização específica. Vínculo de faturamento ainda não verificado: seção cortada na captura. Próxima etapa é leitura desse trecho antes de OAuth. [Evidência e limites](CONFIGURACAO_EXTERNA_I3.md). Supabase e pré-cadastro preservados, Google login ainda desabilitado; sem configuração paga ou OAuth pelo agente, I3 incompleto.

## Pré-cadastro criado e conferido — 27/10/2026

Criação autorizada concluída para a conta escolhida: exatamente um usuário, email confirmado, nenhum login/anonimato/Google. Recibo confere projeto/conta/UUID privadamente. Cadastro público e métodos de entrada continuam desligados; projeto ativo/Free. Pedido omitiu senha e convite; serviço gerou registro interno de senha, sem senha definida ou recebida pelo usuário/agente. [Evidência e precisão](CONFIGURACAO_EXTERNA_I3.md). Não repetir criação. Google, autorização financeira por UUID, schema/API, testes negativos, publicação e dois aparelhos continuam pendentes; I3 incompleto.

## Retomada da chave administrativa — 27/10/2026

Projeto ativo/Free e zero usuários reconfirmados. Entradas privadas pararam na validação local, sem requisições/marcador; a última foi Publishable. Helper agora distingue tipos, remove espaços externos e aceita Secret key ou legado service_role; 11 testes locais aprovados. Nova janela privada aguarda chave administrativa existente, sem criação comprovada. [Registro e limites](CONFIGURACAO_EXTERNA_I3.md). Não repetir com resultado incerto, nem pedir chave pelo chat.

## Janela privada de execução aberta — 27/10/2026

Usuário pediu autonomia para executar o cadastro já especificamente autorizado. Aberta uma única janela **Atlas I3 - chave privada**, com alvo preenchido privadamente; aguarda apenas chave oculta. Precondições/criação única/conferência automáticas após entrada. Última conferência: janela ativa, sem tentativa/recibo; cadastro ainda não comprovado. [Procedimento e retomada](PRE_CADASTRO_ADMIN_I3.md). Não iniciar outra execução enquanto pendente. Autorização não abrange Google, outras contas, SQL de alteração ou publicação.

## Pré-cadastro especificamente autorizado — 27/10/2026

Usuário autorizou criar um único cadastro confirmado da conta escolhida no projeto existente, sem senha/convite. Projeto ativo, Free e zero usuários reconfirmados por leitura; criação ainda não executada. Próxima etapa: localizar chave administrativa existente no painel e orientar entrada privada local, prévia e conferência antes da criação já autorizada. Nenhuma chave obtida ou janela iniciada. [Procedimento e escopo](PRE_CADASTRO_ADMIN_I3.md). Google, schema, publicação e demais alterações continuam separados; I3 incompleto.

## Procedimento de pré-cadastro preparado — 27/10/2026

Identidade Google escolhida pelo usuário, sem email versionado. [Helper administrativo local e procedimento](PRE_CADASTRO_ADMIN_I3.md) preparados para prévia sem escrita e criação explícita de um único usuário confirmado sem senha/convite, com entrada administrativa privada futura. Nove testes locais do helper aprovados; integração remota e entrada interativa não executadas. Próxima etapa: autorização específica antes da criação, por exigência do usuário. Nenhum usuário criado ou segredo administrativo obtido; última contagem real zero. Código do app, migrações, Google e publicação inalterados; I3 incompleto.

## Inspeção do formulário de criação — 27/10/2026

Captura mostra Email, Password e Auto confirm user marcado. Código público do formulário exige senha não vazia; referência oficial da API administrativa permite email confirmado sem senha. Orientação atual: fechar sem salvar e escolher privadamente a conta Google; preparar depois procedimento administrativo sem senha, com autorização específica antes de criar. [Evidência e limites](CONFIGURACAO_EXTERNA_I3.md). Nenhum usuário, segredo administrativo ou alteração remota nesta inspeção. Última contagem zero; I3 incompleto.

## Contagem de usuários confirmada — 27/10/2026

Após persistir a divergência do painel, projeto existente reconfirmado e SELECT remoto somente de leitura de `count(*)` em `auth.users` retornou **zero usuários**, sem dados individuais ou alterações. Estimativa visual de 10 não corresponde à contagem atual; causa não determinada. Próxima etapa: abrir formulário Create new user vazio para inspeção, sem criar/salvar. [Registro e limites](CONFIGURACAO_EXTERNA_I3.md). Código inalterado, nenhuma migração/configuração/criação de usuário/publicação e I3 incompleto.

## Vinculação manual confirmada pelo usuário — 27/10/2026

Usuário respondeu afirmativamente à pergunta específica sobre `Allow manual linking` desligado. Confirmação do painel relatada pelo usuário, sem verificação independente; demais controles conforme última leitura pública abaixo. Próxima etapa: conferir somente se Authentication → Users está vazia ou contém usuários, sem dados pessoais no chat ou criação/alteração de usuários. [Registro vigente](CONFIGURACAO_EXTERNA_I3.md). Sem nova leitura/configuração remota pelo agente, código inalterado e I3 incompleto.

## Email desativado confirmado — 27/10/2026

Leitura após conclusão da etapa Email pelo usuário: cadastro público fechado e todos os métodos retornados em `external` desabilitados, incluindo Email, entrada anônima, telefone e Google. Falta confirmação individual no painel de que vinculação manual está desligada; essa opção não consta na resposta pública. [Registro vigente e próxima conferência](CONFIGURACAO_EXTERNA_I3.md). Sem teste de cadastro/login, alteração de Auth pelo agente, SQL remoto, usuário ou publicação; aplicativo remoto desabilitado e I3 incompleto.

## Cadastro fechado após correção — 27/10/2026

Nova leitura após o segundo relato de conclusão do usuário: `disable_signup: true`, `external.anonymous_users: false`, Email habilitado e Google desabilitado. Configuração pública informa cadastro fechado e entrada anônima desligada; não houve teste negativo de cadastro/login. Vinculação manual continua sem confirmação individual ou verificação independente. Próxima etapa guiada: desabilitar Email e verificar após salvar, além de confirmar vinculação manual no painel. [Registro vigente](CONFIGURACAO_EXTERNA_I3.md). Agente não alterou Auth; aplicativo remoto desabilitado, I3 incompleto.

## Reconsulta do formulário de acesso — 27/10/2026

Depois do relato de conclusão do usuário, duas leituras de Auth settings ainda indicam cadastro público aberto (`disable_signup: false`) e entrada anônima agora habilitada (`external.anonymous_users: true`). Email habilitado, Google desabilitado; vinculação manual não verificada. Continuar orientando o mesmo formulário, com as três opções gerais desligadas e salvamento, antes de avançar para Email. [Evidência atual](CONFIGURACAO_EXTERNA_I3.md). Agente não alterou configuração remota; código e modo remoto desabilitado preservados.

## Retomada — 27/10/2026

Recuperado o HEAD remoto `300098a` na branch I3, sem commits posteriores no momento da consulta. Projeto existente ativo em São Paulo e organização Free reconfirmados. Consulta pública somente de leitura de Auth mostrou cadastro ainda aberto e Email habilitado; Google/anônimo desabilitados. Vinculação manual não verificada. [Registro atual e próxima etapa guiada](CONFIGURACAO_EXTERNA_I3.md). Nenhuma configuração remota foi alterada; o aplicativo continua com modo remoto desabilitado. I3 permanece incompleto.

## Início da configuração externa — 26/10/2026

O usuário criou pessoalmente `atlas-financeiro-i3`. Consulta somente de leitura confirmou projeto ativo em São Paulo e organização Free. [Registro e limites](CONFIGURACAO_EXTERNA_I3.md). Auth/API ainda não foram inspecionados/configurados pelo agente; nenhuma migração, Google real, publicação ou dado pessoal foi enviado. O modo remoto do aplicativo continua desabilitado. As afirmações seguintes de ausência de serviço referem-se ao checkpoint local anterior.

## Estado vigente após ligação da interface — 26/10/2026

O resumo atual está em [STATUS_I3_LOCAL.md](STATUS_I3_LOCAL.md). Runtime/controlador estão ligados às telas, com bloqueio visual de logout/troca de conta, acesso offline após associação e envio condicionado à sessão verificada. A cópia I3 preserva metadados e não é aceita pelo importador I2. O modo remoto permanece desabilitado por padrão, sem configuração real. I3 incompleto; pendências locais e externas explicitadas no resumo. As seções seguintes preservam os lotes anteriores e não substituem este estado.

## Retomada após encerramento da VM

Em 26/10/2026 foi recuperado `34b6566`, posterior a `6a7c308`, na mesma branch I3. [Diagnóstico de recuperação](RECUPERACAO_I3.md), preservado em `3885cc4`. Os registros após esta seção descrevem o checkpoint inicial e são históricos.

Lote local posterior: corrigidos os 9 erros de TypeScript do Auth/controlador; proveniência da associação persistida; conflito aceito mantém o comando original como evidência, sem reenvio/efeito nos saldos; invalidação de sessão e respostas atrasadas protegidas por geração. Expiração mantém a concessão offline após associação; logout bloqueia memória/recarga e eventos automáticos não a reabrem. Essas políticas estão testadas no controlador, **ainda sem ligação à interface** neste lote.

`npm run check` aprovado: **189 testes/1 ignorado**, typecheck/build, **20 de navegador** e **3 de PWA**. Foram adicionados 25 testes de política, adaptador/callback e controlador com SQL embarcado. Sem Google real, JWT/PostgREST, conexões independentes, aparelhos físicos, configuração externa ou dados pessoais. Próximo lote: ligar runtime e controles de sessão/associação/situação às telas, exportando metadados I3 sem reduzi-los ao backup I2. I3 permanece incompleto.

Atualizado em 26/10/2026. **I1 e I2 concluídos; I3 em implementação local e ainda incompleto.**

Branch de trabalho: `codex/incremento-3-local-foundation`, criada a partir de `43355a50c14a8593c52212409e066d2ace1f0496` da branch `codex/incremento-2-local-finance`. Esse SHA de I2/plano foi confirmado no GitHub nesta retomada e não foi alterado. `main` não foi mesclada.

Checkpoint de código `9f6be3776b001510949b89374656297c85e752b8` enviado e confirmado por igualdade entre HEAD e `git ls-remote` em 26/10/2026. Este registro e a exclusão do cache temporário da CLI são o checkpoint documental subsequente. Nenhum deploy foi acionado pelo agente; o commit usa marcadores de skip e não foi conectado provedor de publicação.

## Autorização vigente

O usuário aprovou o plano de I3 e implementação local, migrações versionadas, testes e checkpoints no GitHub. Antecipou recuperação mínima de exportação I2 em origem/dispositivo novo, preservando IDs, valores, histórico e pendências, com validação integral e atomicidade. Não autoriza restauração completa/gerações de I4, serviços externos, OAuth, SQL remoto, publicação, pagamento/trial ou piloto real.

Política aprovada para o futuro modo autenticado: consulta/escrita offline após primeira associação online; expiração preserva registros e exige nova autenticação para transmitir; logout explícito bloqueia visualização e preserva pendências. Essas funções de sessão ainda não estão disponíveis no aplicativo atual. Não prometer sincronização com aplicativo fechado nem criptografia local.

## Inventário e documentos privados

O usuário nunca usou o Atlas nem cadastrou dados financeiros pessoais. Só existem testes sintéticos conhecidos na VM. Não promover essas bases a inaugural, criar seeds pessoais ou associar/mesclar automaticamente. O primeiro uso será orientado passo a passo. Ver [INVENTARIO_BASES.md](INVENTARIO_BASES.md).

Os quatro originais privados foram encontrados no Drive conectado e lidos integralmente após busca local sem resultado. Cópias de texto ficam ignoradas em `.private/originais/2026-10-26-recuperados/`. A fonte privada deve continuar fora da VM. Não há arquivo adicional a solicitar neste momento. O manifesto inicial de 24/10 continua ausente; o teste de igualdade dos bytes antigos permanece ignorado, sem substituir o manifesto por hashes da leitura atual. Nenhum conteúdo pessoal foi incluído em código, fixtures ou documentação pública.

## Implementação preservada de I2

A aplicação local em `app/` inicia vazia: dinheiro `bigint`, JSON com centavos em strings, contas, categorias, previstos/realizados, transferências com duas contrapartidas, reservas simples, edição por estorno/substituição, histórico, dashboard, outbox atômica, exportação consistente e PWA offline. Os testes de I2 continuam no fluxo completo; a expectativa textual do aviso foi atualizada para distinguir restauração completa da recuperação mínima agora autorizada. `database/modelo_inicial.sql` permanece referência intocada.

## Novo checkpoint local de I3

- Recuperação mínima em Backup: prévia sem gravação, validação completa de formato/grafo/outbox, destino vazio ou exatamente igual, commit único Dexie e ativação posterior. Preserva IDs/proprietário/histórico/pendências, não une nem substitui bases.
- Limites: exportações I2 conhecidas, 10 MiB e 50 mil registros financeiros; arquivos futuros são recusados. Web Locks obrigatório para ativação segura entre proprietários nesta versão. Fechar abas antigas.
- Migração local `supabase/migrations/20261026164923_i3_private_foundation.sql`: entidades, checks/FKs, autorização ativa, RLS de leitura e ledger imutável. Sem grants de escrita financeira ao cliente. `api.i3_readiness()` retorna escrita desabilitada.
- Testes sintéticos de recuperação e SQL, incluindo outro perfil, repetição, arquivo inválido, destino ocupado, falha final e reabertura offline.

Evidência observada após `npm ci` e `npm run check`: **136 aprovados/1 ignorado** (129 unitários e 7 SQL), **20 testes de navegador**, **3 de PWA**, typecheck/build aprovados. O SQL foi executado em PostgreSQL embarcado PGlite com identidade/papéis simulados; não houve Supabase/Auth/PostgREST, advisors ou concorrência entre conexões. Detalhes em [VALIDACAO.md](VALIDACAO.md) e [EXECUCAO_INCREMENTO_3.md](EXECUCAO_INCREMENTO_3.md).

## Ainda não entregue

Google OAuth restrito, associação de conta, política de sessão no runtime, RPC de escrita/carga inicial, envio idempotente da outbox, pull/cursor, conflitos e sincronização entre aparelhos. Tabelas reservadas para recibos/revisão não são uma engine de sincronização. Nenhum teste real de Auth/isolamento remoto/dois aparelhos foi realizado; **não declarar I3 concluído**. Instalação/teclado/ciclo de vida Android físico continuam pendentes.

Nenhum serviço foi criado/configurado e nenhum deploy, SQL remoto ou piloto real foi realizado. Nenhum teste autoriza automaticamente essas ações.

## Retomar após perda da VM

Clonar o GitHub e selecionar `codex/incremento-3-local-foundation`. Ler AGENTS, README, este estado, validação, execução I3 e pendências. Conferir branch/remoto/worktree antes de editar; preservar alterações e não usar reset destrutivo/force push. Código e documentação públicos estarão no último checkpoint remoto confirmado; bancos, arquivos exportados e originais privados não vêm com o clone.

Com Node >=22.12 e Edge instalado, entrar em `app/`, executar `npm ci` e `npm run check`. Desenvolvimento: `npm run dev` em `http://127.0.0.1:5173`. Produção local: `npm run build`, depois `npm run preview` em `http://127.0.0.1:4173`. As origens/perfis têm bases distintas. Para conferir a recuperação, usar somente arquivo sintético em perfil vazio; não apagar perfis pessoais.

Próximo lote autorizado: completar contratos/RPCs/protocolo e testes locais antes de abrir escrita, seguindo [PROXIMA_ETAPA.md](PROXIMA_ETAPA.md). Próximas ações do usuário e limites estão em [PENDENCIAS_INCREMENTO_3.md](PENDENCIAS_INCREMENTO_3.md). I4 continua sem início automático.

## Alternativa Realtime em homologação (candidato)
Cliente CDC opt-in, somente INSERT/UPDATE da tabela atlas_private.sync_heads, com JWT, filtro do proprietário e RLS. Notificações apenas disparam consulta autenticada; polling continua. Script operacional restrito à publicação vazia de staging, sem DELETE/TRUNCATE; não ativar produção sem teste WebSocket e isolamento de identidades reais. O Broadcast anterior continua protegido contra falhas de partições.

## Ensaio de troca de geração I4 (candidato)
Ponteiro de recuperação isolado com CAS por revisão, tombstone após encerramento, validação da persistência de módulos antes de seleção e rollback e recusa de operações obsoletas entre abas. Não é ativação global. Realtime CDC em staging instalado como migração 20261207193829, somente sync_heads INSERT/UPDATE; produção sem publicação da tabela. Entrega real por WebSocket ainda não validada.
