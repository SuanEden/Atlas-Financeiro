# Atlas — padrão de acabamento visual
Decisão corrigida pelo proprietário: o HTML de registro de chamados é referência para qualidade do CSS, organização, hierarquia, superfícies, estados de interação e responsividade, não para cores. Preservar a identidade Noir (fundo #090a09, acento #c5fb42) e Daylight (fundo #f4f5ed, acento #176b46) da versão 0.11.50; não copiar a paleta azul, marcas, lógica, scripts ou dependências da referência.

## Organização
- styles.css: estilos existentes e layouts especializados; mantém as variáveis originais de tema.
- ui/design-system.css: entrada CSS canônica, importa os módulos na ordem definida.
- ui/design-tokens.css: escala 4/8/12/16/20/24/32 px, raios 11/18/22 px, largura 1380 px, tipografia, foco, sombras e superfícies derivados da paleta existente.
- ui/design-components.css: composição e acabamento compartilhados, estados hover/focus/active, tamanhos, diálogos, campos e responsividade; efeitos leves e respeito a reduced-motion.
- opening.css: arte e paleta Midnight originais, sem fontes remotas.
Manter cores semânticas e cartões/gráficos personalizados. Não introduzir cores próprias em componentes comuns; preferir tokens existentes. Não ocultar overflow do documento: a régua de saldos rola localmente. Não animar valores financeiros nem aplicar transformações a gráficos arrastáveis.

## Validação
0.11.51 teve 585 testes aprovados (5 ignorados); nesta correção a regressão visual deve confirmar paleta original nos dois temas, superfícies, estados de foco, redução de movimento, responsividade de 320 a 430 px e fluxos completos. Revisão humana das capturas ainda necessária.
