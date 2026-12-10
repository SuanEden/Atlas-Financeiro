# Restauração de fábrica (contrato de implantação)

Não é importação de um backup vazio. Sem seed automático e sem alteração do Google. O mesmo proprietário precisa voltar ao fluxo de associação inicial **Iniciar uma base vazia**.

## Ordem obrigatória

1. Backup consolidado com validação integral e revisão atual. Suspender gravações por proprietário com recovery fence, nunca globalmente.
2. Registrar o início irreversível da revogação pelo administrador (`factory_reset_begin_bank_revocation`); a partir desse ponto, mesmo uma falha parcial impede abortar o fence. Revogar todos os Items explicitamente configurados para o proprietário na Pluggy, com DELETE /items/{id}; confirmar GET 404/410 por item. Não confundir ocultação no NEXO com revogação no provedor. Resposta parcial/erro mantém a operação pendente. Nenhum item arbitrário enviado pelo cliente é aceito.
3. Registrar comprovante da revogação no servidor, vinculado ao fence. A operação de purge é administrativa, específica do proprietário, transacional; manter outras contas e auth intactas.
4. Após o purge, reservar uma nova geração UUID no servidor e expor apenas ao proprietário (`stagedFactoryGeneration`). A reserva não ativa a geração nem libera gravações. Trocar geração em todos os módulos e invalidar gravações, bootstrap, recuperação, importação e clientes antigos. A seleção de uma nova geração precisa rejeitar todos os caches anteriores, inclusive planejamento, regras, conciliações, vínculos e vault. Não reativar um fence após purge por abort.
5. Reabrir o login com o mesmo Google, associação vazia explícita, sem copiar origem I2 nem seed. Confirmar contagens zero em todos os módulos ativos. Requer autorizações bancárias inéditas antes de nova conexão; lista antiga de secrets não pode restaurar Items revogados.

## Esta alteração

Implementa a etapa de revogação no gateway exclusivamente durante fence administrativo, com confirmação explícita, lista configurada do proprietário, verificação posterior no provedor, reentrada idempotente, e bloqueio de consultas durante freeze/estado bancário desativado. Não executa a revogação em produção. Não é ativação de reset: o contrato de comprovante, purge e novo namespace ainda precisa ser integrado e homologado antes de qualquer deploy destrutivo.

## Limites da reserva de geração

A geração reservada só existe após o purge transacional e a comprovação de contagens zero. A aplicação ainda precisa associar o namespace de todos os módulos ao identificador, e a API precisa rejeitar clientes e operações de gerações anteriores antes de liberar o fence. Não executar este SQL em produção nem reabrir gravações apenas por existir uma geração reservada.

## Associação vazia no servidor (candidata)

`api.i4_initialize_empty` aceita somente a geração reservada da conta autenticada e a confirmação explícita `INICIAR UMA BASE VAZIA`. Constrói um bootstrap vazio no servidor, sem manifesto, origem I2 ou backup fornecido pelo cliente. Repetições retornam o mesmo recibo. A revisão 1 contém somente metadados do protocolo; os registros financeiros permanecem zero. O fence não é liberado: o cliente ainda precisa implementar isolamento integral e um protocolo de gravação vinculado à geração. A operação não está publicada nem habilitada em produção.

O cliente candidato permite confirmar a associação vazia e conferir o recibo contra o único lote esperado. A cópia financeira é preparada em `factory-<UUID>` sem substituir a base ativa. Nenhum módulo auxiliar ou autorização de gravação é ativado por essa conferência.

## Checkpoint auxiliar candidato

A conferência usa escopo local `factory-<UUID>.<servidor>` distinto de URL/OAuth, leitura separada de planejamento, obrigações, orçamentos, vault e laboratório de recuperação e um adaptador de Storage sem fallback às chaves anteriores. Ainda não é a montagem do workspace ativo; os componentes e exportadores/importadores precisam usar esse contexto antes da liberação do fence.

## Protocolo candidato de ativação

A ativação administrativa mantém o fence legado, exige checkpoint vazio concluído e confirmação de homologação. RPCs `i4_*` exigem o UUID ativo da própria conta, recusam bootstrap e utilizam o contexto transacional para permitir gravações somente na geração autorizada. O gate global continua valendo. O cliente ainda não seleciona esse protocolo para a base ativa; não chamar a ativação administrativa em produção antes de integrar e testar todos os consumidores de armazenamento e RPCs.

## Reconexão bancária candidata

A preparação vincula o inventário exato dos Items a revogar ao fence; a confirmação exige a mesma contagem e o gateway rejeita divergência de configuração. A reconexão exige autorização administrativa da geração ativa, Item diferente do inventário revogado e comprovante de consentimento novo verificado diretamente no provedor. O gateway recebe a geração e intersecta os Items autorizados pelo servidor com os secrets configurados. Clientes legados permanecem bloqueados. A integração do fluxo de consentimento do provedor e a homologação real ainda são necessárias; nenhuma conexão foi efetuada nesta alteração.

## Cliente de transporte vinculado

O adaptador Supabase pode criar um novo transporte imutável associado à identidade e ao UUID da geração. Chamadas de leitura e gravação usam RPCs i4 explícitos; bancos usam o parâmetro da geração; operações bootstrap e troca de proprietário são rejeitadas. O adaptador legado nunca é redirecionado. Este transporte ainda precisa ser selecionado por um controlador com armazenamento integralmente isolado; não libera a aplicação em produção.

## Montagem do workspace ativo — candidata

Após confirmação online de geração ativa, o gate cria um segundo controlador, com transporte imutável i4, política e IndexedDB de escopo exclusivo. O feed inicial exige o bootstrap vazio identificado pela geração. Clientes antigos permanecem congelados e não são redirecionados. A origem I2 e a importação/restauração integral por arquivos ficam bloqueadas no novo controlador até existir proveniência de geração homologada. O consentimento bancário real e a homologação de produção continuam fora desta etapa.

## Revisão da superfície de segurança

Os três RPCs que precisavam de privilégios elevados delegam a implementação a `atlas_private` (não exposto na Data API). Todos os RPCs `i4_*` no schema `api` executam como invoker; o acesso anônimo e a execução administrativa por authenticated são negados. As implementações privadas continuam validando o proprietário e a geração, com search_path fixo. A homologação do provedor permanece separada.

## Limite da publicação 1.0.0

O versionamento 1.0.0 do aplicativo não autoriza a instalação do SQL candidato nem a ativação de uma restauração de fábrica em produção. Os clientes sem geração reservada mantêm o protocolo I3 existente e as conexões atuais. A API de restauração permanece em homologação; o usuário dispensou o acesso interativo ao painel Pluggy, portanto a revogação/reconexão com provedor real não está homologada. Importação integral de backups na geração ativa continua bloqueada até validar a proveniência. Nenhum reset, revogação ou alteração do banco de produção faz parte desta publicação.

## 1.0.1 — solicitação de restauração

A Central de dados permite exportar uma cópia criptografada, reabrir o próprio arquivo e conferir sua integridade e revisão financeira antes de registrar uma solicitação identificada no servidor. A API guarda somente UUID, hash, revisão e data, valida conta e revisão e permite cancelamento. A solicitação não congela a conta, não revoga bancos e não executa purge; executionEnabled permanece false. O backup não é uma transação global de todos os dispositivos. A execução destrutiva exige validação administrativa independente do backup, inventário do provedor e ativação do protocolo, ainda não liberada em produção.

## Vínculo administrativo ao protocolo da Central de dados

Aplicar `supabase/admin/factory_reset_prepare_intent_candidate.sql` somente depois das dependências do fence, purge candidato e intake. A preparação administrativa deve usar `factory_reset_prepare_from_intent(request_id, digest_verificado, confirmacao)`, que deriva o proprietário e a revisão do pedido registrado, rejeita hash divergente e serializa com o cancelamento. O identificador da solicitação torna-se o fence. A verificação independente do backup e do inventário real do provedor permanece obrigatória; um hash declarado não comprova sozinho a completude, e a lista de refresh não comprova ausência de Items na Pluggy. Nenhuma instrução SQL deste arquivo inicia a preparação, a revogação ou a exclusão. Não liberar o protocolo de produção sem homologação dessas evidências.
