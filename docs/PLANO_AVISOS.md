# Avisos com o app fechado (véspera e dia aprovados; código pronto, desligado)

Feito em 28/12/2026. Código implementado na branch; nada aplicado no Supabase nem publicado. Sem a chave pública no build, o botão fica escondido. Antes disto, o app só mostra "Para pagar" quando aberto e oferece "Lembrar na agenda" (uma data por vez).

## O que avisar (proposta)
Contas, parcelas e faturas: um aviso na véspera e outro no dia, pela manhã.

## Privacidade
O aviso diz só "Você tem um vencimento amanhã. Abra o NEXO Bank." Sem nome, valor ou banco. O servidor guarda apenas o endereço de envio do aparelho e as datas.

## Como funciona (Web Push)
1. Em "Mais", botão "Ligar avisos"; o Android pede permissão. Botão para desligar.
2. O app envia ao Supabase o endereço de envio e as próximas datas; atualiza a cada abertura.
3. Uma função agendada no Supabase envia o aviso no dia certo.
4. `app/public/sw.js` mostra o aviso e abre o app ao tocar.

## Limites
- Exige entrada na nuvem.
- Conta nova ou paga só entra ou sai da lista quando o app é aberto de novo.
- O Android pode atrasar avisos conforme a economia de bateria.

## Precisa de autorização separada
Tabela nova no Supabase (migração), chaves de envio guardadas como segredo, publicação da função e do agendamento, e publicação do app.

## Para ligar (cada passo exige autorização)
1. Gerar o par de chaves VAPID (P-256) e um segredo do agendamento (32+ caracteres). Nunca versionar os privados.
2. Aplicar `supabase/migrations/20261228120000_atlas_push_reminders.sql` (testar antes em ambiente descartável). O script `supabase/admin/factory_reset_purge_candidate.sql` passa a exigir esta migração.
3. Publicar a função `atlas-push` sem verificação de JWT, com os segredos `ATLAS_PUSH_CRON_SECRET`, `ATLAS_PUSH_PUBLIC_KEY`, `ATLAS_PUSH_PRIVATE_KEY` (campo `d`, base64url) e `ATLAS_PUSH_SUBJECT`.
4. Agendar um POST diário às 11:00 UTC (8h de Brasília) com o cabeçalho `x-atlas-cron` (pg_cron + pg_net, segredo no Vault).
5. Pôr `VITE_ATLAS_PUSH_PUBLIC_KEY` em `.github/workflows/atlas-pages.yml` e publicar o app.
6. Testar em um Android real.
