# Plano: novo layout do celular

Iniciado em 26/12/2026. Segue `PADRAO_VISUAL.md`. Etapas 0 a 2 feitas; abas e barra publicadas. O computador não muda.

## Etapas
| Etapa | Entrega | Pronto quando |
|---|---|---|
| 0 | Inventário completo das funções e imagens das telas atuais | Lista abaixo conferida no app |
| 1 | Peças comuns: cores de categoria, botões, janelas, carregamento, rosca, linha de categoria | Testes passam |
| 2 | Barra de baixo e tela "Mais" | Toda função continua alcançável |
| 3 | Início | Desenho final aprovado e itens do inventário presentes |
| 4 | Limites | Idem |
| 5 | Gastos, Contas/Bancos e demais telas | Idem |
| 6 | Polimento: animações, olhinho, sinal de nuvem, letra grande, tema claro | `npm run check` |
| Futuro | Avisos com o app fechado (precisa de envio pelo servidor) | Decidir depois |

Em cada etapa: imagem, aprovação, implementação, teste e, só com autorização, publicação.

## Barra de baixo (aprovada em 26/12/2026)
Início, Gastos, **Adicionar (+)**, Limites, Mais. Bancos/Contas passam para "Mais" e ganham atalho no Início. Substitui a barra atual (Início, Extrato, Adicionar, Bancos ou Contas, Mais).

**Etapa 2 feita e publicada (26/12/2026):** barra Início, Gastos, +, Limites, Mais; atalhos "Minhas contas" e "Bancos" no Início. Limites abre Planejamento > Organização > Orçamentos (a tela própria é a etapa 4).

**Etapas 3 e 4, primeira entrega (26/12/2026, v1.0.27):** Início com rosca, linhas de categoria e aviso de limite; Limites com rosca de livre, grupos de atenção e "Novo limite" (os detalhes antigos ficam em "Detalhes por categoria"). Falta do desenho: "Você tem hoje" e "Guardado" (precisam da regra de contas), "Guardar dinheiro" e escolher o mês no topo do Início.

**Regra dos saldos (aprovada em 26/12/2026):** "Você tem hoje" soma contas disponíveis; "Guardado", reservadas; restritas fora; sem saldo conferido, sem número. Início já mostra os dois e "Guardar dinheiro" (abre transferência); publicado na v1.0.28.

**Etapa 5, primeira entrega (26/12/2026, desenho aprovado, publicada na v1.0.30):** Gastos e Contas no celular (`ui/PhoneLists.tsx`). Tocar no item abre a janela com as mesmas ações de antes. Contas ganhou as abas Disponível/Guardado (e Restrito, se houver). O computador não muda. Faltam as demais telas.

**Etapa 5, Bancos (26/12/2026, desenho aprovado, v1.0.40):** no celular com nuvem (`remote/PhoneBanks.tsx`): lista de bancos, "Conectar banco", "Cuidar das conexões" (testar, vincular, Meu Pluggy, desligar automáticas) e janelas do banco, da conta e da conferência. Estado e ações continuam em `PluggyReadPanel.tsx`; o computador não muda. Testado em 390 px com banco simulado, não com a Pluggy real. Faltam as demais telas.

**Etapa 5, Novo lançamento (26/12/2026, desenho aprovado, v1.0.41):** no celular, valor grande, categorias em círculos ("Mais" abre a lista completa), conta e data lado a lado, "Regras da repetição" recolhidas e um botão só; o X fecha. Computador não muda. Faltam as demais telas.

**Etapa 5, Categorias (26/12/2026, desenho aprovado, v1.0.42):** no celular (`ui/PhoneCategories.tsx`): aviso de gastos sem categoria, busca, lista com ícones, janela com Editar e Excluir/Arquivar, biblioteca e arquivadas em janelas. Computador não muda. Faltam Planejamento, Investimentos e Central de dados.

**Etapa 5, Planejamento · Visão geral (26/12/2026, desenho aprovado, v1.0.43):** no celular (`ui/PhonePlanning.tsx`): um número, período em janela e uma linha por bloco, que abre o mesmo conteúdo do computador. Faltam as abas Organização, Compromissos e Crédito, Investimentos e Central de dados.

**Etapa 5, Planejamento · Orçamentos (26/12/2026, v1.0.44):** no celular o anel e a lista continuam (`ui/LimitsOverview.tsx`); o formulário, os detalhes e o histórico passam para janelas. Computador não muda.

**Etapa 5, Planejamento completo (26/12/2026, desenhos aprovados, v1.0.45):** Organização, Compromissos e Crédito no celular. `ui/PhoneFold.tsx` transforma cada bloco do computador em linha ou botão que abre janela, com os mesmos campos. Faltam Investimentos, Central de dados e a etapa 6.

**Etapa 5, Investimentos e Central de dados (26/12/2026, desenhos aprovados, v1.0.46):** carteira com um número principal, "Adicionar ativo" e linhas que abrem janelas; na Central de dados, pendências em destaque, "Exportar backup" como botão principal e cada item em janela. Falta a etapa 6.

**Etapa 6, ajustes finais (26/12/2026, desenhos aprovados, v1.0.47):** mês no topo do Início, botão para esconder valores, Letra grande em Mais, nome no sinal da nuvem e tema claro conferido.

**Tela de entrada (27/12/2026, desenho B aprovado, v1.0.48):** mesmo padrão do app no celular e no computador, sem valores reais; a lamparina saiu desta tela.

**Versão 2.0.0 (27/12/2026):** acabamento comum em `ui/polish.css` (botões, abas, campos, barras de andamento, rolagem e caixas recolhíveis).

## Inventário das telas atuais (etapa 0, 26/12/2026)
Conferido no app local com dados inventados (390 px, tema escuro, sem nuvem nem banco ligado) e no código. Itens que só aparecem com nuvem, banco ou erro vieram do código e não foram vistos na tela.

**Topo:** marca, versão (tocar atualiza), trocar tema. **Barra de baixo:** Início, Extrato, Adicionar, Bancos (ou Contas), Mais.

**Início** (`ui/MobileHome.tsx`): quanto posso gastar até a data e por dia; aviso de falta de dinheiro; "Conferir contas"; entrou/saiu; até 4 categorias com limite (perto/passou); relatório do mês; ver gastos; definir limites; aviso de automação; contas a pagar com lembrete na agenda; assinaturas; divisão do dinheiro; relatório completo com pendências.

**Extrato** (`ui/Views.tsx`): novo lançamento; Inteligência NEXO; aviso de operações pendentes; classificações locais; fila de revisão de categorias; busca; filtros de período, status, categoria e conta; limpar; paginação; por lançamento: categoria, editar, estornar, histórico, estornos bancários e desfazer vínculos.

**Novo lançamento** (`ui/Forms.tsx`): despesa, receita ou transferência; valor, conta, categoria, descrição, data; mais detalhes (status, certeza, recorrência).

**Bancos:** situação da importação automática; conexões (dependem do serviço).

**Mais:** Bancos conectados, Minhas contas, Categorias, Central de dados, Investimentos, Planejamento, Nexo Listas, Aparência e, mais abaixo, compartilhar.

**Contas:** nova conta; saldo e data de conferência; disponível/reservado; editar, excluir ou arquivar, reativar, conciliar; transferir ou separar reserva.

**Categorias:** nova; biblioteca; contadores; revisão; editar, excluir ou arquivar, reativar, remover da lista.

**Central de dados:** importar planejamento; nuvem; diagnóstico; contagens; importar contas por JSON; exportar e importar backup; ambiente de testes; configuração inicial; sessão; backup automático criptografado.

**Investimentos:** carteira e planejamento de investimentos; patrimônio, aportes, resgates, rendimento, distribuição, evolução, carteira por ativo, nova conta.

**Planejamento:** Visão geral; Organização (orçamentos, metas, investimentos, classificação, necessidade, preferências de conta); Compromissos (recorrências, compartilhadas, previsões); Crédito (cartões, dívidas); projeção, alertas, relatório mensal e exportações.

**Limites** (Planejamento > Organização > Orçamentos, `ui/MonthlyBudget.tsx`): mês; salvar e remover limite; realizado, compromissos, limite, restante e "após compromissos"; subcategorias; categorias sem limite; nuvem, atualizar, pendências, conflitos, tentativas preservadas; histórico.

### Problemas encontrados (corrigir nas etapas indicadas)
- "Definir limites" no Início abria outra parte do Planejamento. **Corrigido na etapa 2** (26/12/2026).
- Barra perto do limite verde em Limites: no resumo do celular agora é amarela; nos detalhes antigos continua verde.

## Peças comuns (etapa 1; só as abas já estão nas telas)
- `ui/category-style.ts`: cor e ícone por categoria. Fora das seis fixas: ícone de etiqueta e uma de seis cores extras escolhida pelo identificador (renomear não muda). Subcategoria herda da principal.
- `ui/CommonPieces.tsx`: linha de categoria, rosca, botão salvar (normal, salvando, salvo, falta algo), barras de carregamento e "Tentar de novo".
- `ui/tab-motion.tsx`: animação dos títulos das abas. **Já nas telas** (26/12/2026, a pedido): Planejamento, Investimentos, Categorias/Central de dados e Novo lançamento. Só no celular; publicado em 26/12/2026.
- `DialogFrame` (`ui/Forms.tsx`): opção `dirty` pergunta antes de descartar. Nenhuma tela liga a opção ainda.

## Diferenças entre o desenho e o app
- "Você tem hoje" e "Guardado" precisam de regra definida sobre quais contas somam; sem saldo conferido, não mostrar número.
- "Guardar dinheiro" precisa reaproveitar as metas existentes.
