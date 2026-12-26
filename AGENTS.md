# Continuidade do Atlas Financeiro

- Para retomar a estabilização da v0.11.79, consulte `docs/NEXO_INTELIGENCIA_01179.md`. Confirme a versão oficial com o título público e `release.txt` do GitHub Pages. Confira o CI e a compatibilidade dos PRs #82, #85 e #91 antes de integrar mudanças em persistência e conciliação.

- Retomada mais recente: `docs/RETOMADA_2026_10_28.md` e `docs/COMPATIBILIDADE_I3.md`. Buscar sempre o HEAD remoto atual de I3. Compatibilidade local reforçada; gate false, arquivamento/recuperação total I3/provas físicas continuam abertos.

- Para I3, o resumo vigente após recuperação da VM está em `docs/STATUS_I3_LOCAL.md`. Conferir o HEAD remoto mais recente; `6a7c308`, `34b6566` e números antigos nas seções históricas não são pontos para retroceder. Estado/execução/validação preservam histórico; ler primeiro suas seções atuais.

- Ajustes de interface devem seguir [docs/DIRETRIZES_UI_UX.md](docs/DIRETRIZES_UI_UX.md), preservando a linguagem visual e o escopo de I2.

- A VM de trabalho é descartável. Código e documentação técnica sanitizada só estão preservados depois de commit e push confirmados no GitHub.
- Antes de editar, conferir branch, remoto, estado do worktree, `README.md`, `docs/ESTADO_ATUAL.md` e `docs/VALIDACAO.md`. Preservar alterações existentes; não usar reset destrutivo, limpeza ou force push.
- Os Incrementos 1 e 2 estão concluídos e devem ser preservados. Em 26/10/2026 o usuário aprovou o plano e autorizou implementação local de I3 em branch própria, migrações versionadas, testes locais e checkpoints no GitHub. Também autorizou recuperação mínima de exportação I2 em origem/perfil vazio, preservando IDs/histórico/outbox, com validação e atomicidade. Restauração completa e gerações permanecem em I4. Ver `docs/EXECUCAO_INCREMENTO_3.md`.
- Nunca versionar especificações pessoais originais, dados financeiros reais, bancos, exportações, comprovantes, backups privados, segredos, `.env` reais, `node_modules` ou artefatos temporários. Arquivos ignorados também podem desaparecer com a VM.
- Não configurar, publicar ou habilitar serviços externos, deploy, faturamento, trial ou recursos pagos sem autorização específica. Push de código não autoriza deploy.
- Trabalhar em branch própria sem publicação automática e fazer checkpoints remotos coerentes. Antes do push, revisar explicitamente os arquivos preparados e procurar segredos ou dados pessoais.
- A aplicação fica em `app/`. Para validar o estado local completo, executar `npm ci` e `npm run check`; esse fluxo cobre unitários, typecheck/build, navegador e PWA offline. Registrar apenas resultados realmente observados em `docs/VALIDACAO.md`.
- `database/modelo_inicial.sql` é somente referência não aplicada. Migrações em `supabase/migrations/` são artefatos locais; nunca aplicá-las remotamente sem autorização específica. Separar evidências de PostgreSQL embarcado com identidade simulada, navegador local e integração real de Supabase/Google/dois dispositivos. Não declarar I3 concluído sem os testes reais obrigatórios.

## Padrão permanente do proprietário — consistência global
- Toda função nova, correção visual ou polimento deve ser avaliada em todos os módulos equivalentes do NEXO Bank, inclusive desktop, mobile, tema claro/escuro e estados de carregamento, vazio, erro, foco e desabilitado. Propague o padrão por componentes e tokens compartilhados; não deixe uma tela equivalente desatualizada nem replique CSS/lógica desnecessariamente.
- Antes de implementar, inventarie os usos existentes; prefira corrigir a fonte canônica. Preserve diferenças legítimas de domínio, permissões, privacidade, integridade financeira e acessibilidade. Funcionalidades específicas não devem ser copiadas para contextos onde não fazem sentido.
- Exceções ao padrão somente quando o proprietário solicitar expressamente comportamento diferente (documente o escopo). Registre módulos revisados, alterações compartilhadas e evidências de testes; não declare consistência global sem validar.
- Carregamento padrão: N do NEXO iluminado, sem telas de acesso ou restauração transitórias. A restauração só aparece após confirmação do estado do servidor; nunca libere gravações antigas ou dispare reset automaticamente.
- Planejamento, simulação e registros reais permanecem separados. Reutilize as metas e sincronização canônicas em investimentos e planejamento, sem inventar saldos, rentabilidade ou aportes realizados.

- Carregamento da abertura e das recargas: tela inteira limpa, sem cartão. O carregamento dentro do app já aberto continua compacto, com fundo externo transparente e somente o cartão com superfície própria. Preserve o conteúdo já autorizado por trás quando disponível, sem revelar dados antes da autenticação nem permitir operações durante bloqueios.

- Na abertura inicial, o cartão compacto transparente deve ficar sobre a estrutura pública e inerte do NEXO (navegação, cabeçalho e placeholders sem valores), respeitando o tema. Depois de autenticar, use a estrutura real; não renderize nem cacheie dados financeiros para simular o fundo antes da verificação. Teste a presença visual do fundo e sua remoção quando a interface real estiver pronta.

## Motion design — padrão compartilhado do NEXO
- Use motion.css e motion.tsx como fontes compartilhadas; preserve os tokens cromáticos, dados financeiros, semântica e fluxo de segurança. Evite efeitos duplicados por página.
- Microinterações de 140–240ms, entradas de 320–480ms, gráficos de até 650ms; efeitos ambientais lentos, decorativos, sem bloquear conteúdo. Não mova cartões durante organização por arraste. Não use pulsações como sinal falso de sincronização.
- Transição circular de tema com View Transition quando disponível e fallback imediato. Respeite prefers-reduced-motion, toque e teclado. Valores animados são apenas apresentação e a leitura acessível conserva o valor final exato; sem arredondar centavos no domínio. Destaque somente novos IDs confirmados na coleção carregada, nunca resultados de filtros ou a primeira leitura.
- O cartão compacto de carregamento e a estrutura transparente atrás dele ficam fora das animações de página. Não use captura de dados privados como fundo da autenticação.

- Título da aba do navegador: somente NEXO Bank, sem versão ou hash. Manter versão/commit dentro da interface, em metadados HTML e release.txt para atualização e verificação de publicação. Intensificar motion com feedback finito em navegação, listas, abas, detalhes, ícones, gráficos e elementos decorativos, respeitando movimento reduzido e sem modificar o carregamento ou a identidade visual.

## Conversas longas (pedido do proprietário em 26/12/2026)

Quando a conversa ficar longa a ponto de gastar tokens sem necessidade por causa do contexto acumulado (já houve resumo de contexto, muitas etapas ou imagens, ou mudou o assunto), avisar o proprietário em uma frase e gerar um arquivo TXT curto, para baixar ou copiar, com só o necessário para continuar em uma conversa nova: projetos, estado atual, forma de trabalhar e pendências. Sem segredos nem dados financeiros. Escrever em português simples.

## Padrão visual do celular (26/12/2026)

Antes de mexer em telas, ler `docs/PADRAO_VISUAL.md` e `docs/PLANO_LAYOUT_CELULAR.md`.
