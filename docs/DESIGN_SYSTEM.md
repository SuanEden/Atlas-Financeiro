# Atlas Glass — padrão visual oficial proposto
Referência: HTML "Registro de chamados" entregue pelo proprietário em 07/12/2026. Foi utilizada somente a linguagem visual (azul-marinho/ciano, vidro, hierarquia, dimensões e responsividade). Não foi incorporado código de chamados, dados de analistas, marcas, ExcelJS ou CDN.

## Tokens
Fonte: Figtree/Inter se instalada, sistema como fallback, sem chamadas externas. Fundo escuro #060C1C, claro #E9F0F9. Acento escuro #8CC8FF / #5FD4F6, claro #0045A6 / #006D9E (contraste de texto branco no botão). Verde/vermelho/âmbar preservam significado de receitas, despesas e alertas. Cartões personalizados e séries de gráficos permanecem configuráveis.
Espaçamento 4/8/12/16/20/24/32px; controle 11px, cartão 18px, diálogo 22px; controles principais 44px. Gutter responsivo e largura de conteúdo 1380px. Navegação móvel existente preservada, campos de edição a 16px.
Fonte canônica: app/src/ui/design-system.css, carregada depois dos estilos legados. Layouts especializados permanecem no styles.css; não adicionar paletas locais novas. Usar tokens compartilhados, manter cores semânticas e estados de foco, suportar prefers-reduced-motion.

## Validação
Testes Playwright para ambos os temas, navegação, diálogos e ausência de overflow; captura do dashboard anexada à execução. Regressão completa e inspeção visual ainda necessárias antes da publicação. O tema de acesso mantém a arte GIF original e paleta escura independente da preferência de interface. Nenhuma mudança nas migrações, autorização ou dados financeiros.

### Correção da primeira validação
A execução 47906895862 aprovou 86 testes de navegador, ignorou 4 e encontrou 4 falhas: duas asserções de fundo no planejamento e duas regressões de largura a 430px. Fundo translúcido explícito sob os degradês e extensão do carrossel vinculada ao token de gutter corrigem as causas. Testes antigos mantidos; nova cobertura verifica 320/360/390/430px e fundo dos cartões nos dois temas. Nova validação necessária.
