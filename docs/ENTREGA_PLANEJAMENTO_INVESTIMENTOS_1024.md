# Candidato 1.0.24 — Planejamento e Investimentos
Padrão SUAN 2.0 rev. 1.7: https://docs.google.com/document/d/1ORuJD300-dV3BC6F5AUB49o2wZ8Hid5aEcNZdcZCytU/edit
Base: 7eddf144f2695179370911f08f1716204467a4a7 (1.0.23). Branch: codex/nexo-planejamento-investimentos-1024.
## Diagnóstico e decisões
- FinancialSearch mostrava apenas obligationCents do livro-caixa. O cadastro pessoal de recorrências é outra fonte, sem datas/IDs de liquidação. Estimar meses completos para despesas mensais ativas com valor definido; discriminar dia conhecido/desconhecido, sem somar ao livro-caixa, sem assumir pagamento, sem gerar eventos e sem dados reais no repositório. Outras frequências ficam explicitamente fora deste cenário por falta de âncora temporal.
- InvestmentOverview distingue transferências, ajustes e outros fluxos. Não inferir rentabilidade desses valores. Posições declaradas têm retorno não realizado próprio; não somar aos saldos conciliados. Histórico reconstrói saldo contábil a partir de postings, exige referência confirmada até o corte e não inventa cotações. Histórico parcial deve permanecer identificado.
- Preservar metas/reservas canônicas e simulador existente; não gravar simulação no ledger, não alterar autenticação, persistência, sincronização, schema, infraestrutura ou dependências.
## TRACE
| Requisito | Implementação | Teste previsto |
|---|---|---|
| DATA/COMP-CHART | recurrence-estimate.ts, PlanningRegistrySummary, FinancialSearch, PersonalPlanning | recurrence-estimate.test.ts; planning.spec.ts, cenário recorrente |
| REF-003/004/005 | InvestmentInsights, AssetPositionsPanel, investmentHistory | financial-insights.test.ts; planning.spec.ts, detalhe por mês |
| REF-013 | design-components.css, telas e cartões | planning.spec.ts, 320/360/375/390/430/768/1024/1440, claro/escuro |
| metas/simulação | InvestmentPlanSimulator, Goals existentes | goal-planning.spec.ts |
| AUTH/SEC | sem alteração de regras de acesso ou dados | regressão CI |
## Validação
Candidato implementado na branch. Testes adicionados, execução CI e inspeção visual ainda não comprovadas neste registro. Homologação, integração, publicação e verificação oficiais dependem de evidências. Rendimento mensal e retorno acumulado real não apurados sem dados específicos; retorno declarado por ativo permanece separado. A distribuição usa barras acessíveis com percentuais clicáveis, não gráfico circular. Não certificar dispositivos físicos, Safari ou integração autenticada por emulação. Rollback: manter versão anterior e, se autorizado, reverter commit e publicar artefato compatível; sem migração de dados.
