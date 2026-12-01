# Atlas Financeiro — configuração de produção I3

## Configuração da implantação

- Repositório: `SuanEden/Atlas-Financeiro`, branch `main`.
- Projeto Vercel: `atlas-financeiro`.
- Origem estável usada pelo frontend para o callback: `https://atlas-financeiro-suaneden.vercel.app`.
- Projeto Supabase oficial: `atlas-financeiro-i3` (`https://zxancpaardzuqyyikwio.supabase.co`).
- Projeto Supabase de homologação: `atlas-financeiro-realtime-staging` (`https://eiqsrredrboxxhxwibyy.supabase.co`).

Variáveis da Vercel que pertencem **somente ao ambiente Production**:

| Variável | Valor / finalidade |
|---|---|
| `VITE_ATLAS_REMOTE_MODE` | `integration` — identifica a configuração de integração; não abre o gate financeiro do banco. |
| `VITE_SUPABASE_URL` | URL do projeto oficial `atlas-financeiro-i3`. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Chave publicável do projeto oficial. Nunca substituir por chave secret/service_role. |
| `VITE_ATLAS_AUTH_ORIGIN` | `https://atlas-financeiro-suaneden.vercel.app`. |

O modo local continua sendo o padrão em `/`. A entrada na integração é explícita em `/?cloud=1`; configurar as variáveis não importa nem sobrescreve dados locais. As variáveis de Preview continuam isoladas e apontadas para homologação. Não copiar a URL/chave de produção para branches Preview.

## OAuth — URLs que precisam permanecer alinhadas

- Origem JavaScript autorizada no cliente OAuth Google: `https://atlas-financeiro-suaneden.vercel.app`.
- Redirect URL permitida em Supabase Auth: `https://atlas-financeiro-suaneden.vercel.app/auth/callback`.
- Callback do provedor Google para Supabase: `https://zxancpaardzuqyyikwio.supabase.co/auth/v1/callback`.

O frontend constrói o retorno em `/auth/callback`. A configuração do provedor Google e da lista Redirect URLs é gerenciada no painel Supabase/Google; variáveis Vercel não substituem essa configuração. Não colocar Client Secret em variáveis `VITE_*`, código ou Git.

## Estado verificado e limites

### Homologação

Na consulta de 01/12/2026, o projeto de homologação estava ativo e respondia ao SQL. Foram confirmados: schemas `api`, `atlas_private` e `atlas_security`; seis rotinas no schema `api`; `api.i3_readiness` como SECURITY INVOKER retornando schema financeiro v4; somente `api` incluído na configuração de schemas expostos junto aos schemas padrão `public` e `graphql_public`; 16 tabelas privadas com RLS e nenhuma sem RLS; uma autorização ativa; uma identidade Google; nenhum evento de ciclo de vida; e gate de escrita habilitado **somente nesse ambiente de testes**.

### Produção

O projeto oficial foi identificado e sua URL e chave publicável foram obtidas pela integração Supabase. Entretanto, as consultas SQL e a leitura do histórico de migrações falharam com `28P01 password authentication failed for user "postgres"`. Portanto, nesta execução não foi possível confirmar o schema efetivamente exposto, a versão financeira hospedada, o estado atual do gate ou a aplicação da migração P03 v4 no banco oficial.

A última evidência versionada do projeto registra o protocolo remoto com escrita bloqueada e a migração v4 ainda pendente de homologação/validação em produção. Não inferir que o estado do staging também vale para produção. Não habilitar escrita financeira, associar/importar a base pessoal, aplicar a migração v4 ou substituir dados enquanto o acesso SQL oficial e o backup verificável não forem recuperados.

## Próxima ação técnica obrigatória

Restabelecer a conexão administrativa SQL do projeto oficial com a credencial PostgreSQL atual (a credencial usada pelo conector está sendo rejeitada). Depois, fazer leitura somente, confirmar o histórico de migrações, schemas, RLS, autorização e gate; produzir/verificar backup; comparar a migração `supabase/migrations/20261108040000_p03_versioned_entity_management.sql` com o estado real; só então aplicar a migração faltante e validar as RPCs autenticadas. A ativação de escrita financeira continua sendo uma etapa separada, condicionada a testes reais de sessão, isolamento, backup e sincronização.
