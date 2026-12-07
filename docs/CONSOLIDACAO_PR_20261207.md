# Consolidação dos PRs legados — 07/12/2026
Base oficial: 0.11.39, commit 500e53e. Inventário dos 17 PRs por descrição, caminhos do patch e leitura seletiva da main. Não equivale a equivalência integral de cada diff. Não fazer merge cumulativo. O PR #27 foi encerrado como substituído após conferência do patch integral; os demais permanecem abertos até verificação suficiente.

| PR | Evidência na main / decisão |
| --- | --- |
| #39 | Planejamento CAS, armazenamento separado, backup criptografado e UI presentes; homologar PC/Android e revisar diferenças. |
| #38 | Backup criptografado presente; gateway ainda usa cooldown em memória; gate distribuído somente em staging. |
| #37 | Planejamento unificado, recorrências e compartilhamentos presentes; revisar diferenças funcionais. |
| #36 | Catálogo atual usa category-library; não reinserir a implementação antiga sem conferir idempotência. |
| #35 | Preflight ausente: portado com regras específicas de Pages e ambientes separados. |
| #34 | Polling/foco presentes; otimização de projeção e índices ainda precisam de revisão. |
| #33 | Falso positivo de Sincronizado corrigido neste candidato; confirmação depende de resultado do motor e sessão vigente. |
| #32 | UI substituída por revisões recentes; verificar paginação e responsividade sem restaurar CSS antigo. |
| #31 | Proteção por geração/epoch e testes presentes; revisar diferenças remanescentes. |
| #30 | OAuth atual usa origem corrente e callback Pages; não restaurar redirecionamento Vercel. |
| #29 | Proteção de colisões de IDs e polling presentes; verificar equivalência dos testes. |
| #28 | Realtime privado aplicado somente no staging; cliente atual não usa assinatura. Não promover sem teste de isolamento e commit. |
| #27 | Encerrado como substituído: patch integral de polling 10 s e listeners de foco/rede/visibilidade já presente na main 500e53e. Homologação física e issue #26 continuam abertas. |
| #13 | Migração v3 e testes existem na main; protocolo atual evoluiu a v4. |
| #7 | Guard de compatibilidade antes do cursor e testes presentes; arquivamento versionado já evoluiu. |
| #5 | Gráficos, recorrências e conciliação presentes; não restaurar UI antiga. |
| #2 | Login I3 publicado via Pages; configuração hardcoded de origem Vercel antiga não deve ser reintegrada. |

## Auditoria de segurança (somente leitura)
Advisors em 07/12: staging 3 RPCs SECURITY DEFINER autenticadas (planning_read, planning_compare_swap, pluggy_claim_refresh); produção 2 RPCs de planejamento. Proteção contra senhas vazadas desabilitada nos dois. RLS sem política em 3 tabelas privadas de staging e 2 tabelas privadas/admin de produção: confirmar que não existe DML direto e que RPCs aplicam autorização, não conceder políticas por reflexo. Nenhuma permissão alterada. Histórico remoto: staging 19 migrações, produção 16, timestamps divergentes. Não executar db push automático. Revisão individual e testes negativos necessários.
## Revisão individual das RPCs e privilégios
Consulta de catálogo em ambos os ambientes, sem ler registros financeiros:
- planning_read e planning_compare_swap: search_path fixado em pg_catalog, EXECUTE negado a anon e permitido a authenticated; ambas exigem auth.uid() com app_access ativo e restringem leitura/escrita ao proprietário. CAS também exige revisão esperada, ownerId, schemaVersion, coleções obrigatórias e limite de tamanho.
- pluggy_claim_refresh: somente staging; search_path fixado, anon sem EXECUTE, verifica identidade ativa e item autorizado para o mesmo proprietário; claim atômico por uma hora. Não existe na produção.
- As cinco tabelas sinalizadas pelos advisors (três staging, duas produção) têm RLS habilitado e nenhuma permissão direta SELECT/INSERT/UPDATE/DELETE para anon ou authenticated. A ausência de políticas nessas tabelas privadas é coerente com o acesso restrito; não criar permissões adicionais.
- A revisão estática e de catálogo não comprova o comportamento de todos os testes negativos nem substitui homologação. Não alterar funções ou permissões em produção.
## Próximos critérios
- I4: confirmar geração isolada, troca atômica com rollback e reconciliação de módulos, sem substituir base real durante o ensaio.
- Pluggy: validar gate distribuído e autorização somente com staging/conta autorizada, sem movimentar dinheiro.
- Sincronização física: testar edição nos dois sentidos, offline, reconexão, conflitos e recuperação em segundo dispositivo.
- CI completa antes de merge. Publicação oficial continua GitHub Pages.
