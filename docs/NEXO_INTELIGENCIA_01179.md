# Inteligência NEXO — v0.11.79
Central no início e extrato, padrões por expressão normalizada, escopo de conta e direção, revisão explícita individual/em lote, conflitos exigem escolha. Reutiliza classificação local e alocação append-only de faturas manuais. Pagamentos conectados seguem a conferência existente, não se presume novo abatimento. O fluxo bruto de caixa continua intacto; não há dedução geral das compras de cartão em relatórios. Regras locais, sem envio automático a gestor. Nenhum dado real alterado.
## Estabilização em 09/12/2026

A referência de recuperação é a v0.11.78, commit `04ca24b9ab5d3e93740f8c5d9e683736d91e6f3d`. O título, o arquivo `release.txt` público e o deployment bem-sucedido do GitHub Pages coincidiram.

O PR #91 passou no typecheck e no conjunto unitário/build, com seis falhas de seletores em desktop e mobile nos conjuntos de navegador. Os testes agora identificam a conta na região do dashboard e verificam os dois seletores de planejamento individualmente. A checagem de ausência após o logout ainda abrange a página inteira.

A candidata recusa outra categoria para uma regra de mesma expressão, conta e direção. Estornos parciais e múltiplos podem ser vinculados até o valor da compra. Cada crédito mantém o lançamento bancário e o mês de liquidação. O extrato aplica os filtros antes de agrupar e paginar. Se o filtro encontra apenas o crédito, a compra aparece como contexto do subitem.

O PR #82 propõe exclusão terminal por protocolo e conflita com a main, onde a remoção da listagem é local. O PR #85 propõe sincronizar padrões versionados e também conflita. A proposta antecede as novas palavras-chave, reclassificações e vínculos de estorno.

A homologação ainda requer Supabase de staging, dois dispositivos, restauração com os módulos financeiros auxiliares e reconciliação de pagamentos manuais e conectados. As classificações, os padrões por palavra-chave e os vínculos de estorno continuam locais. A cópia principal ainda não cobre esses três módulos.

### Evidências desta rodada

- A suíte unitária e de integração aprovou 556 casos em 81 arquivos, com um caso ignorado. Typecheck e build de produção aprovados.
- A rodada de PWA aprovou os três cenários de reabertura offline, restauração I2 offline e instalação da atualização após fechar as abas.
- A suíte completa do Edge aprovou 113 casos em desktop e mobile, com sete exclusões de cenário previstas pela suíte. A execução direcionada aprovou oito casos de estorno parcial, busca no mês seguinte, restauração I2, recusa de arquivo inválido ou destino ocupado e rollback do IndexedDB. O extrato também passou nas verificações de largura de 320, 360, 390, 430, 768, 1024, 1280, 1440 e 1920 px.
- O Supabase de homologação está ativo. Consulta de catálogo confirmou RLS habilitada nas relações privadas de snapshots auxiliares, categorias e revisões. Essa consulta cobriu metadados, sem leitura de registros financeiros. Os testes de isolamento usaram identidades sintéticas em PostgreSQL embarcado. A validação entre aparelhos e com banco autorizado permanece pendente.
- O build sinaliza um chunk acima de 500 kB. Nenhum ganho de desempenho foi medido nesta rodada.

### Continuação da estabilização

- O vínculo de fatura manual, a alocação em obrigações do planejamento e a conferência bancária verificam o outro histórico antes de gravar. Os fluxos usam o mesmo Web Lock por perfil e servidor. A proteção vale para esses fluxos no mesmo navegador. A rejeição de concorrência entre dois dispositivos requer um vínculo único no protocolo remoto.
- O pacote consolidado v3 acrescenta padrões por descrição e palavra-chave, reclassificações, vínculos de estorno e registros retirados da listagem. A leitura é compatível com os pacotes v1 e v2. O laboratório valida e reabre o conteúdo da nova seção em armazenamento descartável. Ativar uma geração global continua pendente.
- A Inteligência NEXO abre recolhida com a contagem real de pendências. Padrões por palavra-chave podem ser desativados e reativados, preservando a classificação existente.
