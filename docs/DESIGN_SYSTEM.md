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

## Padrão permanente do proprietário — consistência global
- Toda função nova, correção visual ou polimento deve ser avaliada em todos os módulos equivalentes do NEXO Bank, inclusive desktop, mobile, tema claro/escuro e estados de carregamento, vazio, erro, foco e desabilitado. Propague o padrão por componentes e tokens compartilhados; não deixe uma tela equivalente desatualizada nem replique CSS/lógica desnecessariamente.
- Antes de implementar, inventarie os usos existentes; prefira corrigir a fonte canônica. Preserve diferenças legítimas de domínio, permissões, privacidade, integridade financeira e acessibilidade. Funcionalidades específicas não devem ser copiadas para contextos onde não fazem sentido.
- Exceções ao padrão somente quando o proprietário solicitar expressamente comportamento diferente (documente o escopo). Registre módulos revisados, alterações compartilhadas e evidências de testes; não declare consistência global sem validar.
- Carregamento padrão: lamparina compacta, sem telas de acesso ou restauração transitórias. A restauração só aparece após confirmação do estado do servidor; nunca libere gravações antigas ou dispare reset automaticamente.
- Planejamento, simulação e registros reais permanecem separados. Reutilize as metas e sincronização canônicas em investimentos e planejamento, sem inventar saldos, rentabilidade ou aportes realizados.

- Carregamento compacto: fundo externo totalmente transparente, sem cortina preta, gradiente ou desfoque; somente o cartão da lamparina possui superfície própria. Preserve o conteúdo já autorizado por trás quando disponível, sem revelar dados antes da autenticação nem permitir operações durante bloqueios.

- Na abertura inicial, o cartão compacto transparente deve ficar sobre a estrutura pública e inerte do NEXO (navegação, cabeçalho e placeholders sem valores), respeitando o tema. Depois de autenticar, use a estrutura real; não renderize nem cacheie dados financeiros para simular o fundo antes da verificação. Teste a presença visual do fundo e sua remoção quando a interface real estiver pronta.

## Motion design — padrão compartilhado do NEXO
- Use motion.css e motion.tsx como fontes compartilhadas; preserve os tokens cromáticos, dados financeiros, semântica e fluxo de segurança. Evite efeitos duplicados por página.
- Microinterações de 140–240ms, entradas de 320–480ms, gráficos de até 650ms; efeitos ambientais lentos, decorativos, sem bloquear conteúdo. Não mova cartões durante organização por arraste. Não use pulsações como sinal falso de sincronização.
- Transição circular de tema com View Transition quando disponível e fallback imediato. Respeite prefers-reduced-motion, toque e teclado. Valores animados são apenas apresentação e a leitura acessível conserva o valor final exato; sem arredondar centavos no domínio. Destaque somente novos IDs confirmados na coleção carregada, nunca resultados de filtros ou a primeira leitura.
- O cartão compacto da lamparina e a estrutura transparente atrás dele ficam fora das animações de página. Não use captura de dados privados como fundo da autenticação.

- Título da aba do navegador: somente NEXO Bank, sem versão ou hash. Manter versão/commit dentro da interface, em metadados HTML e release.txt para atualização e verificação de publicação. Intensificar motion com feedback finito em navegação, listas, abas, detalhes, ícones, gráficos e elementos decorativos, respeitando movimento reduzido e sem modificar o carregamento ou a identidade visual.
