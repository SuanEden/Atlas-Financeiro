# NEXO Bank — candidato 1.0.25, lotes iniciais
Fonte: [Padrão Mestre SUAN 2.0, revisão 1.7](https://docs.google.com/document/d/1ORuJD300-dV3BC6F5AUB49o2wZ8Hid5aEcNZdcZCytU/edit).
Baseline main 86aed4bc3efa895a7b1a44b4000f623eb80c1af0, v1.0.24. CI main e Pages concluíram com sucesso (runs 49543685264 e 49543685278); versão realmente servida não confirmada aqui.
## LEGACY / RESUME / TRACE
- AGENTS, README, estado, validação, diretrizes UI, design system, dependências e arquivos do lote inspecionados. Baseline estática: horizonte fixo no resumo, cadastro e livro-caixa; controle de projeção independente; histórico de investimentos ignorava mês selecionado; orçamento listava todas as categorias; erro de nuvem repetido e aviso anterior mantido ao iniciar tentativa.
- Preservar centavos exatos, ledger e registros manuais separados, controle de acesso e backup. Não alterar schema, serviços ou dados. A projeção de saldo futuro parte de hoje por contrato financeiro existente e explicita essa diferença; o horizonte em meses é compartilhado. Histórico termina no mês selecionado e não projeta saldos futuros.
| Requisito | Arquivos | Teste previsto | Estado inicial |
|---|---|---|---|
| Períodos de planejamento | Views, PlanningRegistrySummary, PersonalPlanning, FinancialInsights | planning.spec.ts; recurrence-estimate.test.ts | NOT_RUN |
| Investimentos | FinancialInsights | planning.spec.ts, histórico 3/6/12 | NOT_RUN |
| Orçamento | MonthlyBudget | budget-offline.spec.ts e revisão visual | NOT_RUN |
| Alertas duplicados | PersonalPlanning | planning-cloud-sync.test.ts, navegador e sessão real | NOT_RUN |
## ENV / QA / MOBILE / DONE-001
Shell sem acesso DNS ao GitHub; clone/build local bloqueados. CI via PR é alternativa para testes automatizados; não equivale a homologação visual. Não houve inspeção de screenshots nem teste autenticado real. MOBILE REF-013 e UX/SEC/DATA/ENG/RELEASE aplicáveis, não homologados. Faltam matriz integral de rotas/temas/larguras/estados, avaliação dos efeitos aplicáveis, manifesto completo, auditoria de cartões/dívidas e sessão, agrupamento das demais listas, período da consulta/dashboard, revisão visual integral, integração e publicação. Não declarar conclusão nem mesclar antes das validações exigidas. Rollback do lote: descartar branch sem tocar na produção.


## Lote 3 — horizonte e listas
O controle do horizonte fica disponível nas abas de previsão, recorrências, cartões e dívidas. A soma manual em aberto usa o mesmo número de meses. Metas com alvo ou registro de reserva e recorrências/obrigações de valor não nulo e não zero aparecem primeiro; cadastros restantes ficam em seção expansível. Nenhum registro é removido. Teste de navegador amplia a verificação do horizonte de 12 meses para cartões e dívidas (NOT_RUN neste ambiente).
A agregação do crédito conectado continua pendente: posição manual usa liabilityPosition e abatimentos vinculados; saldo bancário é informação distinta, e connected-bills não identifica com segurança uma fatura manual equivalente. Pagamentos reportados podem pertencer ao ciclo anterior. Não somar ao total confirmado sem vínculo verificável, nem reduzir os controles de sessão. Requer fixture representativa e validação autenticada para corrigir a conciliação e o erro de sessão.

## Lote 4 — consulta e painel inicial
A seleção inclusiva do dashboard passa a determinar também a previsão do livro-caixa e a consulta de recorrências. Meses completos mantêm valores por competência, meses parciais não recebem previsões sem dia confirmado. Recorrência manual continua separada, com dia conhecido limitado ao último dia do mês. Testes sintéticos adicionados para recortes parciais, limites inclusivos e fevereiro bissexto; execução CI não confirmada neste registro. Gráficos personalizados preservam seus recortes independentes; homologação da equivalência visual e demais requisitos ainda necessária.

## Lote 5 — sessão e acesso ao seletor
A validação do SHA 80604ba passou em unitários/build, mas falhou em quatro cenários de navegador na localização exata do controle Horizonte (137 passaram, 7 ignorados, PWA não executada). Atributo acessível explícito no seletor, sem relaxar testes. O controlador de planejamento rejeitava uma RPC iniciada enquanto a reverificação da sessão invalidava temporariamente onlineVerified; agora aguarda a verificação existente, ou a executa se a sessão associada expirou. Mantém bloqueio explícito, identidade, geração/store, recuperação, expiração e checagem pós-RPC. Testes sintéticos de renovação concorrente e logout antes de RPC adicionados; sessão real e nova CI ainda não comprovadas.

## Lote 6 — consolidação de fontes
CommitmentPosition compartilha a posição de parcelas/faturas manuais, pagamentos vinculados e recorte temporal entre Cartões, Dívidas e indicadores. Quando os registros do caixa e manual têm valores positivos simultaneamente, não apresenta soma sem reconciliação; o total consolidável permanece indeterminado. Saldos bancários são apresentados de forma informativa, separando valores credores, positivos e desconhecidos; fechamento e total informado da fatura não são quitação. A validação autenticada e vínculo explícito entre obrigações bancárias e registros de caixa continuam necessários para uma consolidação completa. Testes sintéticos adicionados; CI deste SHA ainda não confirmada.

### Lote 7 — Cenários, carteira e organização de controles
- Planejamento encaminha o mês selecionado à consolidação de compromissos.
- Simulador apresenta marcos derivados do mesmo cálculo nominal, permite copiar explicitamente o valor anotado de uma reserva para o cenário e prioriza metas com valores.
- Carteira prioriza posições com valores registrados; cópias de segurança têm seção própria, independente das ações de sincronização.
- Teste de marcos inclui taxa zero, perda, prazo curto e horizonte não múltiplo de seis. Homologação visual e CI desta revisão ainda não comprovadas.
