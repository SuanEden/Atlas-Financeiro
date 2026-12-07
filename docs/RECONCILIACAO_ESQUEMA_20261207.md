# Reconciliação de esquema — 07/12/2026
Comparação por catálogo (sem ler lançamentos): 20 tabelas nos schemas atlas_private/atlas_security em cada ambiente; nomes, tipos, nulabilidade e estado RLS/FORCE RLS coincidem. Diferença encontrada na lista de índices: dois índices FK existentes somente em staging.
- Produção: DDL pontual aplicada sob 20261207191350, com lock_timeout de 3 s e statement_timeout de 30 s; índices account_reconciliations_user_event_fk_idx (user_id,event_id) e financial_events_user_recurrence_fk_idx (user_id,recurrence_rule_id) confirmados prontos e válidos.
- Staging já continha as definições idênticas (20261122012017). A migração versionada é idempotente para ambos e para SQL de testes.
- Históricos remotos: 18 migrações produção, 22 staging. Não reescrever timestamps ou executar db push indiscriminadamente. A comparação acima não certifica igualdade de todas as políticas, constraints, funções e históricos.
- Realtime: documentação oficial informa partições diárias gerenciadas pelo serviço e retenção de 3 dias. Health advisors sem achados não comprova entrega WebSocket. Não criar partições gerenciadas por fora do serviço nem ativar flag em produção até teste de entrega.
- Nenhum registro financeiro alterado; a DDL de produção adiciona somente índices.
