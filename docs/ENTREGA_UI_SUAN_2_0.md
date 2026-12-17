# NEXO Bank — aprimoramento de interface SUAN 2.0

Data: 17/12/2026. Trabalho em branch isolada `codex/nexo-design-ui-2-test`. Base candidata v1.0.25: `97485c806ef0783406e0a51dc2ed07befa308952` (PR #102). A referência oficial v1.0.24 permanece em `86aed4bc3efa895a7b1a44b4000f623eb80c1af0`. Não integrar ou publicar sem autorização expressa.

## Diagnóstico e critérios de aceite

A base já tem design system próprio, React, CSS, SVG, Lucide, componentes financeiros, dois temas e regras de interação. A auditoria encontrou ordem visual móvel diferente da ordem do DOM (indicadores secundários precediam o saldo); CTA com texto comprimido em 44 px; primeiro uso distante da ação necessária; feedback de operações somente em região invisível; números de indicadores herdando o estilo pequeno de rótulos por meio de spans de animação; controles de gráficos pouco diferenciados e aviso do ambiente de teste parcialmente coberto pela sidebar. Priorizar saldo conciliado, ações, resultado realizado, resumo e análise sem excluir dados ou a inteligência.

## Fontes e decisões

- [Biblioteca SUAN — Design e UI 2.0](https://github.com/SuanEden/suan-biblioteca-design-ui): AGENTS.md, README, COBERTURA, catálogo inteligente (analise.tsv, fontes-v2.json, inteligente.html), guias de conhecimento 01–07. Consulta perfil dashboard e stack React.
- [Padrão Mestre de Desenvolvimento SUAN](https://docs.google.com/document/d/1ORuJD300-dV3BC6F5AUB49o2wZ8Hid5aEcNZdcZCytU/edit), revisão 1.7 de 15/12/2026; AGENTS do NEXO, docs/DIRETRIZES_UI_UX.md e docs/DESIGN_SYSTEM.md. Decisões locais e identidade do NEXO prevalecem sobre exemplos do catálogo.
- Seleção de cinco referências shadcn/ui, autor shadcn e colaboradores; commit da origem `e6e247e855b0a72d056db5645541a39399ddf6da`, MIT. Arquivos no registro `apps/v4/registry/new-york-v4/ui/` da [origem fixada](https://github.com/shadcn-ui/ui/tree/e6e247e855b0a72d056db5645541a39399ddf6da/apps/v4/registry/new-york-v4/ui). Somente princípios de apresentação/semântica; implementação original sobre os elementos e tokens já existentes, sem copiar código de terceiros nem instalar dependências de UI.

| Referência | Necessidade e escolha | Dependências evitadas / adaptação |
|---|---|---|
| card.tsx | Hierarquia de título, valor e descrição; superfícies flexíveis | Classes Tailwind e cn; CSS semântico do NEXO, números tabulares, sem alterar valores |
| chart.tsx | Grade legível, legenda com estado selecionado e detalhamento | Recharts, Tailwind e cn; manter SVG, séries, inspeção, zoom e geometria do editor |
| input.tsx | Estados inválido/desabilitado e foco | Tailwind e cn; campos nativos/controles existentes, mensagens de erro e área de toque |
| sidebar.tsx | Navegação ativa clara, continuidade do contexto | Radix, CVA, aliases e componentes auxiliares; preservar rotas e sidebar/bottom nav |
| alert.tsx | Feedback persistente e anúncio acessível | CVA/Tailwind; região role=status permanente, alerta semântico e botão de dispensar |

## Implementação

`App.tsx`: status existente visível e dispensável, sem classificar toda mensagem como sucesso. `Views.tsx`: ordem visual e semântica alinhadas no dashboard; saldo primeiro, primeiro uso acessível, resumo de saldos rotulado, resultado sinalizado por seu sinal financeiro já calculado. Mobile mantém ações de lançamento em atalhos e navegação, sem CTA de texto comprimido. `FinanceCharts.tsx`: classes de eixo/grade sem tocar em cálculo ou eventos. `design-components.css`: acabamento em ambos os temas e estados de foco, erro e desabilitado, valores com tipografia correta, alvos de toque e aviso de teste integralmente legível. A lógica de autenticação, persistência, sincronização, cálculos, banco, backups, investimentos e integrações não foi alterada. Não há dependências novas no aplicativo, alteração de versão, migração, configuração de serviços ou deploy.

## Testes e limites

Resultados locais e evidências na seção correspondente de `docs/VALIDACAO.md`. O navegador local é Chromium headless por Playwright, com configuração temporária para usar o executável disponível em vez do canal Edge do repositório. Não versionar a configuração temporária nem capturas, dados, backups ou perfil de navegador. O teste `tests/browser/suan-ui-polish.spec.ts` cobre ordem, criação de conta fictícia, visibilidade/dispensa do feedback, persistência, os dois temas, tipografia dos valores e área de toque. Os testes existentes complementam navegação, formulários, gráficos, responsividade, backup, autenticação simulada e offline. Não houve teste com credenciais, contas bancárias ou dados reais, auditoria integral WCAG ou validação em dispositivo físico; essas verificações não podem ser inferidas do teste local. Nenhuma merge/publicação aprovada.
