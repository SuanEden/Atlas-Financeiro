# Gateway bancário Atlas — homologação segura (07/12/2026)

A versão Pages acessa `/functions/v1/atlas-pluggy` no Supabase configurado. O inventário de 07/12 encontrou a função em staging (v2) e nenhuma função no projeto de produção. A RPC distribuída `api.pluggy_claim_refresh(uuid)` existe apenas em staging. Não basta publicar o frontend para ativar Pluggy.

## Atualização operacional 07/12/2026
O gateway da main foi publicado no projeto de produção (função atlas-pluggy ativa v1, verify_jwt=true); index.ts e handler.ts conferidos com os blobs oficiais. Não se comprovou configuração dos secrets nem consulta real. A RPC de atualização distribuída foi instalada em produção pela migração 20261207154002 (pluggy_refresh_gate_20261207), com RLS, zero itens e claims e execução anônima negada. Não ativar refresh ou copiar credenciais antes de homologação.

## Candidato 0.11.48
O recurso `connections` retorna apenas a lista configurada após verificar o proprietário e acesso ativo, sem chamada à Pluggy. Os UUIDs não ficam mais no código corrente; o histórico Git não foi reescrito. O frontend necessita do gateway atualizado. Publicar a função testada antes do cliente, preservando verify_jwt e secrets existentes. Não confundir configuração com autorização bancária real.

## Candidato 0.11.42
O handler isolado usa a configuração privada do projeto, verifica o JWT no Auth, exige proprietário Google confirmado e consulta `api.i3_readiness` como o próprio usuário (sem service role) antes de qualquer consulta bancária. A lista de itens fica no servidor. A consulta de sessão não chama a Pluggy; conta e item são conferidos antes de ler extratos; não há cache de autorização de conta. Atualização externa fica desativada por padrão e, quando autorizada, exige claim atômico antes do PATCH. Falhas não liberam automaticamente a próxima tentativa. Não há operações de pagamento ou transferência.

## Configuração privada necessária (não inserir valores no GitHub, chats ou build)
- `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET`: credenciais do aplicativo bancário autorizado.
- `ATLAS_PLUGGY_OWNER_ID`: UUID do proprietário Google autorizado **no projeto de destino**, não copiar ID de outro ambiente.
- `ATLAS_PLUGGY_ITEM_IDS`: lista separada por vírgulas dos UUIDs dos itens que o proprietário autorizou nesse ambiente.
- `ATLAS_PLUGGY_ITEM_NAMES` (opcional): objeto JSON privado com UUID autorizado como chave e nome de exibição como valor; na ausência, os rótulos serão Conexão 1, Conexão 2 etc. Não inserir valores reais no repositório.
- `ATLAS_PLUGGY_REFRESH_ENABLED`: omitir (ou 0) até homologar a RPC de claim, allowlist SQL e concorrência. A RPC existe em produção, mas a allowlist permanece vazia.
- Manter `verify_jwt=true` e verificar a política do projeto; nenhuma chave privilegiada no navegador.

O deploy inclui index.ts e handler.ts. A integração falha fechada se faltar configuração ou autorização. Os testes Vitest simulam Auth, RPC e Pluggy sem credenciais reais. Antes de implantar em produção, confirmar secrets e permissões por ambiente, validar origem/CORS, rejeição sem sessão e proprietário não autorizado em staging e fazer consulta real com o próprio usuário. Não habilitar atualização ou importação automática antes de homologação. Não copiar secrets entre projetos sem autorização e verificação. Não executar db push automático nem reescrever histórico. A migração pontual instalada está registrada acima.

Referências: https://supabase.com/docs/guides/functions/auth-headers e https://supabase.com/docs/guides/functions/secrets.

## Incidente de roteamento após 0.11.59
Console do usuário mostrou HTTP 500 em `/api/pluggy?resource=connections`, rota legada em vez do gateway absoluto de produção. O gateway oficial foi republicado sem alteração do código nem da validação JWT; a requisição anônima foi recusada com HTTP 401. A versão candidata 0.11.60 desacopla a seleção do gateway da origem OAuth e força a rota Supabase do projeto de produção, preservando a política CORS restrita. Testes sintéticos adicionados; CI e consulta autenticada real ainda não confirmadas. Nenhuma alteração em dados financeiros ou credenciais.

## Incidente de preflight 08/12
Logs de produção registraram OPTIONS 403 no gateway correto após a publicação de 0.11.62. A origem exata não estava disponível nos logs. A correção retorna preflight vazio com a origem canônica fixa, inclui x-client-info e mantém a recusa de origens externas para GET/POST, JWT, autorização Google, acesso ativo e allowlist. A configuração inválida recebe código de diagnóstico sem expor valores privados. A validação autenticada real continua necessária. A importação de pacote consolidado usa somente a seção financeira validada, sem ativação global ou sobrescrita; o link ?view=backup abre a exportação nativa.

## Origem identificada em 08/12
A captura no celular mostrou o domínio exato atlas-financeiro-nine.vercel.app. A lista CORS aceita esse domínio existente e suaneden.github.io, sem curingas, preservando JWT e as verificações de propriedade. GitHub Pages permanece oficial; não foi criado novo deploy no Vercel. O recurso temporário de limpeza utiliza estornos e arquivamentos versionados após prévia e backup nativo, preservando grupos importados e vinculados.
