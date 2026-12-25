# Plano: NEXO Bank no celular e gestão do dinheiro

Registrado em 25/12/2026. É um plano: nada aqui foi implementado nem aprovado para publicação.

## Objetivo, nas palavras do proprietário
Ver onde gasta demais e onde pode gastar mais; saber quanto pode gastar; quanto separar para lazer, investimento e dívidas; quando começa a juntar dinheiro; relatório do mês; planejar o futuro. No computador a tela está boa; no celular há informação demais.

## Início no celular (proposta)
1. Quanto ainda posso gastar no mês e por dia.
2. Seu mês até agora: entrou, saiu e categorias perto ou acima do limite.
3. Como dividir o dinheiro: contas fixas, dívidas, lazer, juntar/investir.
4. Metas: quando quita as dívidas e quando completa a reserva.

O restante (resumo de saldos, previsões, gráficos, busca, inteligência) passa para "Relatório completo". Nada é apagado. O computador não muda.

## Etapas
| Etapa | Entrega | Base existente |
|---|---|---|
| 1 | Início enxuto no celular; versão no topo sem cortar | `Views.tsx` (Dashboard), `calculateSafeSpend` |
| 2 | Relatório do mês: por categoria e comparação com o mês anterior | gráficos, `management-kpis`, orçamento mensal |
| 3 | Divisão do dinheiro com percentuais escolhidos pela pessoa | orçamento, metas |
| 4 | Plano de dívidas e reserva com datas estimadas | `liabilities`, metas, projeção de saldo |

## Cuidados
- Sem contas conciliadas e despesas com categoria, os números aparecem como "A conciliar"; não inventar saldo.
- Datas futuras são estimativas e a tela deve dizer isso.
- Planejamento continua separado dos registros reais.
