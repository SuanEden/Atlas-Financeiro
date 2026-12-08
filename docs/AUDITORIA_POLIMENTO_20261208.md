# Auditoria de polimento — 08/12/2026

Base oficial 0.11.64 (557fcab). Inventário da árvore: 360 arquivos versionados; 275 em src, tests, scripts, api, funções/migrações e workflows. Revisão dirigida dos módulos de maior risco: shell/build, PWA, domínio/histórico, limpeza, backup, controlador e integração bancária, sincronização e autorização. Não equivale a auditoria manual linha a linha de todo o repositório.

## Achados tratados
- A animação inicial de 662464 caracteres base64 era incorporada em HTML e JavaScript. Um GIF binário de 496846 bytes agora é referenciado pelos shells e incluído no precache. Arte preservada.
- Consultas idênticas simultâneas de conexões, contas e faturas usavam requisições independentes. Compartilhar apenas promessas em voo por sessão e parâmetros; sem cache persistente, sem compartilhar entre usuários.
- Polling financeiro sem operações fazia duas leituras de feed. Eliminar a segunda apenas quando a associação está ativa e não há pendência não resolvida; manter confirmação de ACK e validação de sessão.
- Agrupamento de correções usava união de conjuntos recursiva e três cópias invertidas; usar compressão iterativa e reutilizar ordenação.
- A prévia de limpeza incluía confirmados não integralmente liquidados, que falhavam no estorno. Excluir e sinalizar, preservar categorias associadas; substituir busca aninhada por Set.
- Importador unificado rejeitava cópias válidas com pendência não importável, apesar de existir recuperação segura em destino vazio/idêntico. Oferecer recuperação preservando todas as travas.
- Registro PWA podia perder o evento load quando iniciado tardiamente. Checar readyState.
- Diagnóstico 503 confundia configuração e indisponibilidade transitória; usar código seguro do servidor. Limite de tempo para refresh sem reenvio automático.

## Não remover por aparência de duplicação
Protocolos I2/I3, migrations históricas, portabilidade offline, recibos e estornos auditáveis são deliberados. Preservar contrato dos JSONs, compatibilidade, checks de proprietário, autenticação, idempotência, locks e publicação oficial.

## Próximos pontos de auditoria
Refatorar Views/FinanceCharts/PersonalPlanning/RemoteApp e CSS em incrementos independentes com regressão visual; rever timers e recursos Dexie de hooks auxiliares; medir bundle e tempo de carregamento real; verificar dependências e acessibilidade em todos os fluxos; homologar sincronização PC/Android, integração bancária autenticada e recuperação completa I4. Rever referências do planejamento e faturas na limpeza antes de ampliar seu escopo. Nenhuma alteração em secrets, SQL remoto ou dados reais. Resultados CI devem ser registrados somente após conclusão.

## Correção da validação de navegador
A primeira rodada aprovou 525 testes unitários, typecheck e compilação (HTML 664,80 → 2,33 kB; JavaScript inicial 894,08 → 231,63 kB). O teste antigo exigia o formato base64 no atributo src, incompatível com o GIF externo; mantém-se a verificação de dimensões reais, visibilidade, redução de movimento e conclusão da abertura, agora esperando a decodificação assíncrona. Acrescentado preload do mesmo arquivo e verificação do GIF binário no cache offline. Uma execução atingiu o timeout global de 30 segundos durante a bateria móvel de 28 navegações; a outra passou. Separadas as quatro larguras em casos isolados, mantendo as mesmas asserções e o timeout por caso, sem retries nem relaxamento de critérios. PWA não foi executado na rodada anterior porque o navegador falhou. Nova CI necessária.
