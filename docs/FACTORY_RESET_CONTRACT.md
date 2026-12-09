# Restauração de fábrica (contrato de implantação)

Não é importação de um backup vazio. Sem seed automático e sem alteração do Google. O mesmo proprietário precisa voltar ao fluxo de associação inicial **Iniciar uma base vazia**.

## Ordem obrigatória

1. Backup consolidado com validação integral e revisão atual. Suspender gravações por proprietário com recovery fence, nunca globalmente.
2. Revogar todos os Items explicitamente configurados para o proprietário na Pluggy, com DELETE /items/{id}; confirmar GET 404/410 por item. Não confundir ocultação no NEXO com revogação no provedor. Resposta parcial/erro mantém a operação pendente. Nenhum item arbitrário enviado pelo cliente é aceito.
3. Registrar comprovante da revogação no servidor, vinculado ao fence. A operação de purge é administrativa, específica do proprietário, transacional; manter outras contas e auth intactas.
4. Trocar geração em todos os módulos e invalidar gravações, bootstrap, recuperação, importação e clientes antigos. A seleção de uma nova geração precisa rejeitar todos os caches anteriores, inclusive planejamento, regras, conciliações, vínculos e vault. Não reativar um fence após purge por abort.
5. Reabrir o login com o mesmo Google, associação vazia explícita, sem copiar origem I2 nem seed. Confirmar contagens zero em todos os módulos ativos. Requer autorizações bancárias inéditas antes de nova conexão; lista antiga de secrets não pode restaurar Items revogados.

## Esta alteração

Implementa a etapa de revogação no gateway exclusivamente durante fence administrativo, com confirmação explícita, lista configurada do proprietário, verificação posterior no provedor, reentrada idempotente, e bloqueio de consultas durante freeze/estado bancário desativado. Não executa a revogação em produção. Não é ativação de reset: o contrato de comprovante, purge e novo namespace ainda precisa ser integrado e homologado antes de qualquer deploy destrutivo.
