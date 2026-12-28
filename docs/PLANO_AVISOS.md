# Plano: avisos com o app fechado (proposta, ainda não aprovada)

Feito em 28/12/2026. Nada foi implementado. Hoje o app só mostra "Para pagar" quando aberto e oferece "Lembrar na agenda" (uma data por vez).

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
