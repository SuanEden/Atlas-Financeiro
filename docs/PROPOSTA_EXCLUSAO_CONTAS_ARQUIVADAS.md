# Exclusão de contas arquivadas — proposta para homologação

Base oficial: v0.11.71. Demanda: remover contas arquivadas da lista e permitir novo cadastro com o mesmo nome.

- Exclusão **lógica terminal** (deleted), somente conta previamente arquivada. Não é apagamento físico; o registro, saldos históricos, eventos, conciliações, recibos e backups continuam preservados.
- A conta excluída não aparece em Contas, Investimentos, seletores ou lista de arquivadas. O nome deixa de bloquear nova importação por JSON. Não pode ser reativada, editada nem usada em novo lançamento.
- A interface exige confirmação EXCLUIR, sessão verificada, ausência de sincronização em curso e conferência de vínculos bancários.
- O servidor valida proprietário, versão e transição; não amplia permissões de exclusão.
- Uma exclusão física dos registros financeiros e backups é uma demanda diferente, dependente de regras de retenção e tratamento de referências. Não foi implementada.

## Bloqueio de publicação
O protocolo v4 anterior e seus clientes não aceitam o estado deleted. O script `scripts/sql/nexo-account-delete-draft.sql` é uma proposta de migração, fora das migrações automáticas. Não aplicar em produção nem habilitar `VITE_NEXO_ACCOUNT_DELETE_ENABLED` antes de:
1. Validar o script em PGlite e homologação Supabase isolada, incluindo RLS, concorrência, importações bancárias, backup/restore e todos os dispositivos.
2. Implementar negociação de capacidade e bloqueio/atualização dos clientes antigos, para não permitir que dados novos impeçam a leitura de versões antigas.
3. Verificar todos os pontos de exibição de contas, inclusive planejamento e módulos auxiliares; validar a retenção de histórico financeiro.
4. Gerar migração oficial pelo CLI e implantar em etapas. Não executar exclusões reais durante a homologação.
