# Diretrizes de UI e UX — Incremento 2

Diretrizes fornecidas pelo usuário em 26/10/2026. Aplicam-se à interface existente, preservando a arquitetura e os contratos financeiros aprovados.

- Priorizar celular Android, com boa experiência no computador. Manter branco, verde profundo, tipografia sóbria e valores fáceis de ler; preservar também o tema escuro existente.
- Dar hierarquia e contraste aos títulos, campos, estados e ações. Usar dígitos tabulares e alinhamento consistente nos valores monetários, sem conversão financeira para ponto flutuante.
- Manter novo lançamento acessível nas telas pertinentes. No primeiro uso sem contas, orientar a criação da primeira conta.
- Abrir o formulário rápido com foco no valor. Conta, categoria e descrição devem ser fáceis de preencher; detalhes ficam em área opcional.
- Manter navegação inferior confortável no celular, navegação lateral no desktop e áreas de toque adequadas. Respeitar áreas seguras e a redução do espaço disponível pelo teclado. Formulários devem rolar e suas ações permanecer acessíveis.
- Usar estados vazios reais, carregamento explícito, retorno de sucesso, erro compreensível e confirmação antes de estornar. Conservar os campos em caso de erro.
- Garantir rótulos acessíveis, foco visível, navegação por teclado, foco contido no diálogo, fechamento por Escape e retorno de foco à ação de origem.
- Informar que os dados estão neste navegador/dispositivo, que a outbox contém operações locais ainda sem envio e que é necessário exportar uma cópia fora do aparelho. Nunca apresentar dados locais como sincronizados.
- Apresentar a função de I2 como exportação JSON. Informar explicitamente que a restauração completa está prevista para I4 e não está disponível nesta versão.
- Evitar excesso de cartões, sombras, gradientes, animações e espaços vazios. Aplicar esses recursos apenas quando ajudarem a compreensão; respeitar redução de movimento.
- Não acrescentar dependências decorativas. Usar fontes do sistema e os ícones Lucide já presentes; não buscar fontes ou recursos externos em tempo de execução. A marca SVG e os PNGs da PWA são recursos próprios do projeto.
- Entregar a base vazia. Dados sintéticos pertencem somente a testes isolados; não inserir nomes pessoais, saldos ou indicadores fictícios na aplicação distribuída.
- Fazer ajustes pontuais na interface existente. Não ampliar funcionalidades nem reconstruir a aplicação por preferência estética.

Validação visual e funcional, comandos executados e limites do teste móvel estão em [VALIDACAO.md](VALIDACAO.md). Instalação física no Android não é comprovada pela emulação de viewport no Edge.

## NEXO UI — primeira etapa (08/12/2026)

Padrão aprovado de direção visual: grafite #0E0E10, verde #A6FF00, texto #F5F7FA. Fonte canônica: `app/src/ui/design-tokens.css`; aliases legados permanecem para compatibilidade. Superfícies escuras sólidas #151518/#1B1B1F/#232329/#2C2C33, borda decorativa #3A3A42, funcional #767C86. Texto secundário #B8BDC7, metadados #9AA0A6, positivo #4ADE80, negativo #FF6B6B, aviso #FACC15, informação #60A5FA. Verde reservado a ações e seleção. Tema claro existente preservado. Raios 12/16/24 px; ritmo 4 px; toque principal 44 px. Calendários e seletores existentes usam os mesmos tokens, hoje no fuso America/Fortaleza. Alvos de contraste: 4,5:1 para texto comum e 3:1 para limites funcionais. Sem pesquisa específica de daltonismo. Não alterar contratos financeiros, URL, PWA ou dados pela estética. Pendentes: unificação comportamental dos seletores, revisão visual de telas autenticadas, identidade NEXO Bank e metadados verificados de instituições, auditoria de estilos legados. Não declarar conformidade WCAG integral apenas por estes testes.

Referências: [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [Material 3 color roles](https://m3.material.io/styles/color/the-color-system/), [WAI-ARIA date picker](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/).

## Consistência global — decisão permanente do proprietário (11/12/2026)
Toda implementação funcional ou visual e todo polimento deve ser conferido nos módulos equivalentes e propagado pela fonte compartilhada (componentes, tokens, serviços e validações), salvo exceção explícita do proprietário. Conferir desktop/mobile, temas e estados de interação. Preservar regras específicas de domínio, dados, permissões e acessibilidade. Não declarar a melhoria global validada sem regressão correspondente. Consulte AGENTS.md e DESIGN_SYSTEM.md para o checklist operacional.

## Animação de entrada — exceção pedida pelo proprietário (25/12/2026)
O proprietário pediu uma animação de abertura ao entrar no aplicativo. É uma exceção, restrita a este momento, à regra do carregamento compacto transparente: `app/src/ui/entrance.ts` cobre a tela por cerca de 3 s (no máximo 6 s), uma vez por sessão, com toque para pular e versão parada para movimento reduzido. Não mostra dados. As recargas mostram o N iluminado; ao atualizar pelo número da versão, toca o celeiro de José (`app/src/ui/granary.ts`). Os testes existentes a desligam pela chave local `nexo.bank.entrance-off`; o teste próprio é `app/tests/browser/entrance.spec.ts`.

## Padrões trazidos do Nexo Listas (25/12/2026)

- Escolhas usam `NexoSelect` (e `NexoMonthField` para mês); não usar `select` nem `input type=month` nativos em telas novas. Revisados: Extrato/Planejamento, gráficos, investimentos e orçamento.
- Buscas textuais ignoram acentos (`normalizeSearch`): extrato e filtros de gráficos.
- O botão voltar do Android fecha a lista, o calendário ou a janela abertos (`ui/back-guard.ts`).
- Evidências: typecheck, unitários (612) e navegador local com Chromium em celular e desktop; sem teste em aparelho físico.
- No celular (até 760px) o `NexoSelect` abre como folha no rodapé com fundo escurecido, sem abrir o teclado sozinho. O atalho de tarefas chama-se Nexo Listas e aponta para o app instalável.
- Etapa 1 do plano (Início no celular): abaixo de 761px o painel abre resumido (`ui/MobileHome.tsx`), com o restante em "Relatório completo"; o computador não muda. Sem contas cadastradas, o primeiro passo continua como antes.
- Etapa 2 do plano: "Relatório do mês" (`ui/MonthReport.tsx`), disponível no Início do celular e no painel completo; mês em andamento compara os mesmos dias do mês anterior.
- Etapa 3 do plano: divisão da renda em quatro grupos (`ui/MoneySplit.tsx`), percentuais escolhidos pela pessoa, guardada só neste aparelho (fora do backup e da sincronização).
- Etapa 4 do plano: datas estimadas de quitação das dívidas e da reserva (`ui/money-goals.ts`, `ui/GoalForecast.tsx`), sem juros nem rendimento; usa a meta "Reserva de emergência" quando houver, senão três meses de contas fixas.

## Automações (pedido do proprietário em 25/12/2026)

- Classificação de gastos por estabelecimento ou histórico, estorno de mesmo valor com uma única compra e pagamento de dívida com nome, valor exato e data próxima (`ui/automation.ts`). Na dúvida, não agir.
- Classificações e estornos continuam reversíveis e um vínculo desfeito não volta. O vínculo de pagamento de dívida não tem desfazer no app, por isso a regra é a mais estrita.
- A importação bancária automática já existia e depende da autorização por conta em Bancos.
- Transferência entre contas próprias (`ui/own-transfers.ts`): Pix/TED de mesmo valor, contas diferentes, até um dia de distância e um único par possível. É só uma marcação neste aparelho, reversível por "Não é transferência"; lançamentos e saldos não mudam.
- Baixa de conta fixa (`ui/fixed-bills.ts`): pagamento com o nome da recorrência e valor até 30% diferente, ou mesmo valor, mesma conta e até 3 dias do vencimento, sempre com par único. Marcação só neste aparelho, reversível por "Não é essa conta".
- Aviso de gasto alto (`ui/SpendingAlert.tsx`): até duas categorias que subiram 30% e ao menos R$ 50 sobre os mesmos dias do mês anterior.
- Assinaturas (`ui/subscriptions.ts`): mesma descrição, uma cobrança por mês em 3 dos últimos 4 meses, valor até 15% diferente e datas próximas. Só informa.
- Para pagar (`ui/DueSoonCard.tsx`): vencimentos em até 7 dias e atrasos de até 30. "Lembrar na agenda" abre o Google Agenda só com a data e um título genérico, sem nome nem valor. Não há notificação com o app fechado.
