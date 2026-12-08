# Encerramento funcional — prioridades do parecer financeiro

Base oficial 0.11.54. Esta etapa não modifica registros financeiros nem configura serviços externos.

- P1: homologar cópia protegida e recuperação em laboratório, comparar PC/Android no ambiente de teste, validar consulta bancária somente leitura e conciliação idempotente. A troca da base ativa continua bloqueada até protocolo completo de gerações, rollback e proteção contra clientes antigos. Seguir HOMOLOGACAO_FINAL_20261207.md e PLUGGY_HOMOLOGACAO_20261207.md.
- P2: sugestões de categoria por descrição normalizada exata, usando somente despesas confirmadas ativas, sem preenchimento automático, sem aprendizado para Pix, transferências, reembolsos e pagamentos ambíguos, sem novas categorias ou regras persistidas. Conflito de categorias impede sugestão. Aprendizado mais amplo e reembolsos vinculados ainda exigem desenho e testes.
- P3: carteira já possui custo de aquisição, cotação, ganho e retorno por ativo; acrescentado retorno agregado não realizado. Liquidez, vencimento, classe e patrimônio sem dupla contagem continuam pendentes.

## Implantação do uso pessoal
1. Conferir contas existentes e saldos na data atual. Evitar duplicidade com contas conectadas.
2. Selecionar categorias na biblioteca existente; revisar a prévia e confirmar apenas as desejadas.
3. Confirmar renda líquida, despesas recorrentes, vencimentos, dívidas, investimentos e reservas atuais antes de cadastrar valores.
4. Definir orçamento por categoria, reserva inicial, reserva de emergência e metas com valor e prazo confirmados.
5. Fechar o mês e manter cópia criptografada externa; não depender exclusivamente da nuvem antes de homologar a recuperação.

Nenhum dado pessoal, valor de saldo, dívida, meta privada ou credencial deve ser incluído no repositório. Testes desta alteração ainda dependem da CI.
