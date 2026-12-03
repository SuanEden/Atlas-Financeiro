# Evolução financeira — Entrega 1 (v0.4.0)

Backlog RF-01 a RF-16 e RT-01 a RT-07, recebido em 02/12/2026. Prioridade: qualidade dos dados, orçamento e saldo seguro. Não reconstruir o aplicativo.

## Inventário e escopo
- RF-01 parcial: orçamento mensal por categoria e descendentes; gasto liquidado, compromissos, percentual, saldo restante e histórico local append-only. Limites sem valor permitido. **Não sincroniza nem integra o backup financeiro**; há exportação separada. Persistência sincronizada e restauração de limites pendentes.
- RF-02 parcial: indicador conservador até o fim do mês; exclui receitas futuras e contas de investimento/transporte; deduz compromissos em aberto e usa cobertura somente de reservas conciliadas na conta vinculada. Não supõe vínculo de outras reservas; não é garantia. Atrasos de recorrências não materializadas em meses anteriores ainda exigem tratamento.
- RF-06 parcial: ledger existente com centavos bigint, estornos vinculados, conciliação e proteção por ID bancário. Auditoria financeira completa, duplicidades entre fontes e conciliação de faturas ainda pendentes.
- Dashboard atualizado sem modificar operações financeiras. Não há alteração SQL, migração ou dados pessoais em Git.

## Critérios e testes
Testes sintéticos em domain/decision.test.ts; validação de produção via GitHub Actions. Resultado de execução não presumido neste commit.

## Próximo incremento
Completar persistência/sincronização e backup dos orçamentos com evolução aditiva do protocolo; auditar conciliação e classificação sem reclassificar dados automaticamente. Depois RF-03/RF-04 (dívidas e cartões), RF-07 a RF-12, RF-13 a RF-16, seguindo dependências e critérios de aceitação do backlog.

## v0.4.1 — continuidade
- RF-01: orçamento na nuvem em tabela append-only independente do ledger, com autorização existente, conflito de revisão e idempotência. Escrita online; histórico local anterior preservado e exportável, sem migração automática. Backup JSON de orçamento separado; restauração integrada e fila offline pendentes.
- Auditoria somente leitura: verificação agregada de categorias, liquidações, contrapartidas e transferências. Os resultados específicos da base não são armazenados no repositório. Interface mostra despesas ativas sem categoria, excluindo estornos e substituídos. Não reclassifica registros.
- Corrige seletores dos testes de Planejamento e Central de dados; mantém aviso de limitação de restauração.
- Migração aplicada ao I3, teste de escrita/replay/conflito revertido, 0 registros de orçamento de teste persistidos e sem acesso anônimo. Homologação do cliente e testes de navegador ainda necessários.

## v0.4.2 — fila de qualidade de dados
RF-05/RF-06, implementação parcial: filtros de conta/categoria, fila de despesas ativas sem classificação, agrupamento por descrição normalizada e sugestões conservadoras baseadas em categorias unânimes do histórico realizado. Não altera automaticamente registros, não aprende regras persistentes, não classifica em massa. A reclassificação de despesas realizadas exige mecanismo de metadados independente de estorno e substituição financeira para preservar competência, caixa, origem e deduplicação bancária. Próximo incremento: projeto e validação desse mecanismo, incluindo sincronização e backup. Testes sintéticos de classificação; execução CI necessária.

## v0.4.3 — Central de categorias
Biblioteca selecionável com criação de pais e filhos, reuso de equivalentes, busca, indicadores e atalho para revisão. Ativação das migrações V4 existentes no servidor oficial após ensaio transacional de edição, replay e pull revertido. Nenhum lançamento alterado. Edição e arquivamento exigem a autorização online existente; homologação de dois dispositivos ainda pendente. Reclassificação financeira em lote permanece pendente: não usar estornos para mudar categorias.


## v0.4.4 — experiência móvel integral
- Ajuste do cabeçalho e da identificação de versão para larguras de 320 a 760 px, preservando o acesso à versão e o botão de aparência.
- Biblioteca de categorias organizada em grupos expansíveis; subcategoria selecionada marca visualmente sua categoria superior. Pais e descendentes podem ser desmarcados sem perder outras seleções.
- Cartões de resumo, central de dados, revisão de categorias, ações de categorias, menus e formulários adaptados a toque e largura estreita. Campos editáveis usam fonte de 16 px para evitar zoom automático no Safari móvel.
- Testes Playwright dedicados para navegação entre todas as áreas, ausência de rolagem horizontal em 320/360/390/430 px, criação de conta, importação da biblioteca e formulários no celular.
- Sem mudança no modelo financeiro, lançamentos, regras de sincronização ou identidade visual aprovada. Resultado dos pipelines deve ser registrado após execução.


## v0.4.5 — ajuste de largura estreita
- Corrigida a faixa horizontal de indicadores do dashboard em telas de 320 a 390 px: a extensão lateral agora acompanha exatamente o gutter de 13 px, eliminando o excedente de 3 px identificado no Playwright. Os cartões continuam deslizáveis e todos os valores permanecem acessíveis.
- Revalidação de navegador e PWA pendente após o ajuste.


## v0.4.6 — validação de navegação móvel
- Seletores dos testes Playwright escopados à navegação "Mais" e aos títulos exatos das páginas, evitando ambiguidade com títulos secundários e atalhos da barra inferior.
- A correção de 3 px do dashboard foi validada na primeira largura móvel; formulário e biblioteca passaram em 320 px. A rodada completa de navegação móvel e PWA permanece em validação.


## v0.4.7 — Planejamento em telas estreitas
- Títulos, seletores de mês e editor de orçamento passam a quebrar em linhas/colunas antes de exceder 320 px. Campos e ações mantêm largura mínima zero e ocupam a coluna disponível.
- Diagnóstico Playwright passa a registrar os elementos que ultrapassam o viewport quando uma largura móvel falha.
- Revalidação integral de navegação móvel e PWA pendente.


## v0.4.8 — Central de dados em celulares estreitos
- A Central de dados limita o painel de sincronização às margens internas da seção, elimina margens laterais duplicadas e mantém abas com rolagem interna, sem ampliar a página.
- Barra inferior e contêineres móveis passam a respeitar explicitamente a largura real do viewport.
- Teste de responsividade verifica também os contêineres da Central de dados e das abas móveis.


## v0.4.9 — ciclo de viewport nos testes móveis
- A suíte de responsividade retorna explicitamente ao Início antes de cada largura, evitando reaproveitar a página anterior ao testar 320, 360, 390 e 430 px.
- O primeiro ciclo completo já percorreu todas as áreas até a Central de dados sem rolagem horizontal; a nova rodada cobre os quatro tamanhos de ponta a ponta.

## v0.5.0 — orçamento offline e cópia recuperável
- Cache confirmado e fila persistente em IndexedDB, isolados por conta/servidor. Edição offline após primeira consulta; uma pendência por categoria/mês. Envio em primeiro plano com sessão verificada, leitura antes de gravação, IDs idempotentes e conflitos preservados. A interface separa valores confirmados de alterações ainda pendentes.
- Backup próprio com checksum, validação de proprietário/servidor, histórico confirmado, fila e tentativas preservadas. Recuperação somente em destino de orçamento vazio ou exatamente idêntico; não substitui a base financeira, não regrava histórico remoto. Disponível em Planejamento e Central de dados, separado do JSON do ledger. Histórico local legado continua separado e exportável.
- Sem alteração SQL, lançamentos ou autenticação. Testes sintéticos de reabertura, dois clientes, concorrência, resposta perdida, recuperação e isolamento. Homologação física e restauração administrativa completa permanecem pendentes.

## v0.5.1 — recuperação compatível e correção da interface
A recuperação aceita também histórico confirmado local que contenha integralmente a história da cópia (por exemplo, dispositivo recém-associado já atualizado pela nuvem). Acrescenta pendências por ID, reconhece recibos já existentes, preserva conflitos e recusa colisões; nunca substitui a base ou uma pendência diferente. Corrige o estado do botão Remover limite e reforça a autorização imediatamente antes de transmitir.

## v0.5.2 — homologação de orçamento offline
A v0.5.1 teve 362 testes unitários aprovados e um ignorado, mas falhou no typecheck de um auxiliar de teste por inferência de tipo de UUID. Corrige a anotação e acrescenta teste Playwright desktop/mobile com servidor sintético: fila offline, recarga, reconexão e exportação da cópia confirmada. Resultados finais devem ser verificados no CI.

## v0.6.0 — RF-03/RF-04, primeira entrega de compromissos
Módulo em Planejamento, inicialmente local e explicitamente separado do ledger. Cadastro de dívidas com credor, original, saldo informado, encargos conhecidos e parcelas; cartões com limite, fechamento, vencimento; compras com data e parcelas; faturas agregadas por cartão/data; vínculos de pagamentos realizados, parciais e quitação derivada, proteção contra reutilizar o valor pago e revisão de estornos. Calendário de seis meses separado da projeção oficial para não duplicar obrigações já registradas. IndexedDB por proprietário/servidor, backup separado com integridade, recuperação vazia/idêntica. Sem alteração na base real. Pendente: sincronização cloud, conciliação com previstos/importações, revisão/renegociação versionada, estorno de compras, antecipação, simulação de amortização e integração contábil do saldo seguro. Não declarar RF-03/RF-04 completos. Testes sintéticos e CI.

## v0.6.1 — correção de tipos e vencimentos
A v0.6.0 teve 367 testes unitários aprovados e um ignorado, mas falhou no typecheck da busca pelo nome do cartão. Corrige a discriminação de tipo, preserva o dia de vencimento dos cartões após meses curtos, respeita o primeiro vencimento informado e testa persistência/backup, isolamento e recusa de substituição. CI final pendente.

## v0.7.0 — Planejamento em áreas dedicadas
Visão geral, Orçamento, Dívidas, Cartões e Metas (indicada como futura). Navegação acessível por teclado e responsiva. Dívidas e cartões usam os mesmos registros locais e vínculos, separados na apresentação; cadastros e pagamentos em diálogos. Backups locais de compromissos e orçamentos, além do backup de orçamento sincronizado, acessíveis na Central de dados. Nenhuma alteração no ledger, armazenamento ou sincronização. Corrige escopo dos testes de indicadores e atualiza fluxos de navegador. Sincronização de compromissos, conciliação e metas ainda pendentes.

## v0.7.1 — correção da publicação
A v0.7.0 teve 369 testes unitários aprovados e um ignorado, mas não foi publicada por erros de inferência de tipos no teste de abas e seletor ambíguo do backup de orçamento após centralização. Corrige ambos sem modificar os dados financeiros ou reduzir a cobertura dos testes. Nova validação necessária.

## v0.7.2 — abertura com lamparina
Animação original aprovada pelo usuário, baseada na lamparina bíblica em pixel art. GIF otimizado para abertura (96 × 60, seis quadros, 4384 bytes), substitui a arte compartilhada anteriormente. Mantém pré-carregamento local, preferência por movimento reduzido e liberação imediata após carregamento. Sem alterações financeiras ou de autenticação.

## v0.8.0 — Acordos, antecipações e metas (local)
Renegociação registra novo acordo com saldo anterior, total, motivo, data, parcelas e vínculo ao acordo anterior. Parcelas substituídas preservam pagamentos e IDs; divergência posterior (ex.: estorno) invalida o acordo derivado e exige revisão, sem quitar artificialmente dívida. Antecipação vincula despesa já liquidada às parcelas/faturas futuras em ordem de vencimento, com validação atômica do saldo e capacidade de pagamento. Metas com prazo, objetivo, aportes declarados e progresso; não são saldo bancário nem transferências. Os novos registros integram o backup local de compromissos existente. Não altera ledger, Supabase, sincronização, projeções oficiais ou saldo seguro; sem negociação ou antecipação real junto ao banco. Sincronização, reversão de acordos, aportes vinculados a reservas e homologação física continuam pendentes. Testes do CI devem ser verificados.

## v0.9.0 — Sincronização dos compromissos e metas
Histórico append-only em tabela privada com RLS forçada, autorização e bloqueio de envio já existentes. RPCs invoker, ordem contígua por conta e ID único, comparação de prefixos e replay idempotente. O cliente preserva o histórico local, recebe extensões compatíveis, conserva a fila offline e exige autorização explícita para migrar cadastros anteriores. Históricos divergentes são bloqueados, nunca mesclados automaticamente. A Central de dados mantém backup independente de compromissos. Ensaio SQL em staging revertido: append, replay, prefixo antigo, conflito, isolamento, ausência de update/delete, rejeição de ID nulo; sem registros fictícios persistidos. Migração aditiva em produção. Sem alteração de valores, projeções oficiais ou ledger. Pendente: homologação de dois aparelhos reais, resolução interativa de divergências, backup unificado, vinculação a reservas reais e conciliação do caixa.

## v0.10.0 — Cartões conectados ao banco
A aba Planejamento → Cartões consulta automaticamente as contas CREDIT/CREDIT_CARD das conexões autorizadas já usadas em Bancos, por meio do gateway existente. Exibe nome, instituição, bandeira/final mascarado quando disponível, limites, saldo em aberto, fechamento/vencimento e data do snapshot; campos ausentes são explicitados, consultas parciais sinalizadas. Nenhum cartão bancário é duplicado como cadastro manual ou lançado no ledger. O botão Novo cartão continua disponível para cadastro manual. Os dados bancários não são somados às faturas manuais; conciliação e importação de compras/faturas detalhadas continuam pendentes. Sem alteração no Supabase ou nos saldos. Testes sintéticos de leitura e filtro, com testes de navegador.
