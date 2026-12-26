# Plano: novo layout do celular

Iniciado em 26/12/2026. Segue `PADRAO_VISUAL.md`. Nenhuma tela foi alterada ainda. O computador não muda.

## Etapas
| Etapa | Entrega | Pronto quando |
|---|---|---|
| 0 | Inventário completo das funções e imagens das telas atuais | Lista abaixo conferida no app |
| 1 | Peças comuns: cores de categoria, botões, janelas, carregamento, rosca, linha de categoria | Testes passam |
| 2 | Barra de baixo e tela "Mais" | Toda função continua alcançável |
| 3 | Início | Desenho final aprovado e itens do inventário presentes |
| 4 | Limites | Idem |
| 5 | Gastos, Contas/Bancos e demais telas | Idem |
| 6 | Polimento: animações, olhinho, sinal de nuvem, letra grande, tema claro | `npm run check` |
| Futuro | Avisos com o app fechado (precisa de envio pelo servidor) | Decidir depois |

Em cada etapa: imagem, aprovação, implementação, teste e, só com autorização, publicação.

## Decisão pendente: barra de baixo
Hoje: Início, Extrato, **Adicionar (+)**, Bancos (ou Contas), Mais. O desenho de 26/12 omitiu o botão Adicionar.
Proposta: Início, Gastos, **Adicionar (+)**, Limites, Mais. Bancos/Contas passam para "Mais" e ganham atalho no Início.

## Inventário inicial (completar na etapa 0)
**Início** (`ui/MobileHome.tsx`): quanto posso gastar até a data e por dia; aviso de falta de dinheiro; "Conferir contas" quando falta saldo; entrou/saiu; categorias perto ou acima do limite; relatório do mês; ver gastos; definir limites; aviso de automação; assinaturas; divisão do dinheiro; relatório completo com pendências.

**Limites** (`ui/MonthlyBudget.tsx`): escolher mês; salvar e remover limite; realizado, compromissos, restante e "após compromissos"; subcategorias; categorias sem limite; estado da nuvem, atualizar, pendências e conflitos; tentativas preservadas; histórico local e de limites.

**Outras áreas** (`App.tsx`, `ui/Views.tsx`): extrato, filtros e revisão; contas e conciliação; bancos; categorias; planejamento; investimentos; cópia e recuperação de dados; novo lançamento; compartilhar; tema.

## Diferenças entre o desenho e o app
- "Você tem hoje" e "Guardado" precisam de regra definida sobre quais contas somam; sem saldo conferido, não mostrar número.
- "Guardar dinheiro" precisa reaproveitar as metas existentes.
