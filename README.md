# NEXO Bank (anteriormente Atlas Financeiro)

Base NEXO UI v0.11.67 integrada à main pelo PR #77, CI aprovada. Candidato v0.11.68: identidade visual NEXO Bank, nome de instalação, título versionado, calendário compartilhado e nomes/logos bancários dos metadados autorizados da Pluggy. O repositório, URL, chaves de persistência e contratos técnicos Atlas permanecem compatíveis.

**Checkpoint histórico em 04/12/2026 — v0.11.33:** commit `14f2bfd` incorporado à `main`. O PR #43 foi integrado e a publicação no GitHub Pages concluiu com verificação HTTPS pública. O PR #41 foi encerrado como substituído pela implementação sincronizável.

**Entregas incluídas:** configurações de cartões no histórico append-only e sincronizável (nome, limite, fechamento, vencimento e arquivamento); vencimento individual preservado nas novas compras parceladas, sem recalcular compras antigas; RPCs v2 com bloqueio seguro das RPCs legadas quando o novo tipo de registro aparece; sincronização versionada de posições de investimento e vínculos de pagamentos de cartões; conciliação bancária, obrigações, backup e recuperação já presentes na versão oficial.

**Pendências reais para concluir o projeto:**
- Restauração completa I4, com gerações e troca atômica da base.
- Homologação em aparelhos físicos PC/Android: offline, reconexão, conflitos, sincronização entre dois dispositivos e restauração em segundo aparelho.
- Portar e validar o módulo de planejamento pessoal avançado do PR #39; os PRs antigos #35–#39 precisam ser consolidados por diferença, sem merge cego.
- Evoluir a área Nexos além do link externo atualmente integrado.
- Homologar a integração Pluggy com conta autorizada e dados isolados; não há autorização para iniciar pagamentos ou movimentações bancárias.
- Rever os alertas de segurança do Supabase: proteção contra senhas vazadas está desativada; no staging há três RPCs SECURITY DEFINER que exigem revisão individual, sem revogação cega.
- Reconciliar os timestamps divergentes entre migrações do Git, staging e produção antes de automatizar `supabase db push`.

**Proteção de produção:** o banco contém dados financeiros reais e está com escrita habilitada. Não usar produção para fixtures, testes destrutivos ou migrações experimentais. As migrações deste incremento foram aditivas; nenhum lançamento, pagamento, conta ou saldo foi alterado.

**Publicação oficial:** [Atlas Financeiro — GitHub Pages](https://suaneden.github.io/Atlas-Financeiro/).

**Histórico:** os checkpoints datados de 28/10/2026 e anteriores abaixo registram o estado daquele momento e não substituem este checkpoint atual. Consulte [estado atual](docs/ESTADO_ATUAL.md), [roadmap](docs/ROADMAP.md) e [limites da recuperação](docs/ENTREGA_RECUPERACAO_I3_CHAT.md).


Aplicação pessoal de gestão financeira com prioridade para celular Android, interface em português brasileiro, valores em BRL e datas financeiras no fuso `America/Fortaleza`.

Os **Incrementos 1 e 2** entregam uma aplicação financeira local verificável: domínio em centavos exatos, persistência Dexie, contas, categorias, receitas, despesas, transferências, reservas simples, edição/estorno imutáveis, dashboard, histórico, outbox, backup JSON e PWA offline. Autenticação, envio remoto e restauração completa pertencem aos incrementos seguintes.

## Desenvolvimento local

O projeto de aplicação está em `app/`. Nesse diretório, executar `npm ci`, `npm run dev` e `npm run check`. Dependências e lockfile são locais ao projeto. Não são necessários Docker, serviços externos, conta ou chave de IA para o uso local.

Requisitos: Node.js >= 22.12 e npm; os testes de navegador usam Microsoft Edge instalado. Desenvolvimento: `npm run dev`, em `http://127.0.0.1:5173`. Para testar a PWA, executar `npm run build` e `npm run preview`, em `http://127.0.0.1:4173`. Aguardar o primeiro carregamento online antes de testar offline. Esses dois endereços têm bases locais distintas; usar sempre o mesmo endereço para reencontrar seus dados.

Em **Backup**, o botão **Baixar backup** exporta JSON com histórico e outbox. Nesta branch de I3, a recuperação mínima autorizada aceita uma exportação I2 em origem/perfil vazio ou exatamente idêntico, sem unir/substituir bases. O arquivo inteiro é validado antes da gravação; IDs e pendências são preservados. Restauração completa e gerações permanecem em I4. Guardar a cópia fora do navegador e do aparelho.

**I3 em implementação, ainda incompleto.** Protocolo SQL, motor, sessão/associação e controles de acesso estão implementados e testados localmente com identidades sintéticas. Fundação, autorização única, API somente `api`, Google e protocolo remoto foram instalados com aprovação; **cadastro público e escrita financeira continuam desligados**. Google real no mesmo usuário, recarga/nova entrada e recusa de outra conta foram conferidos, sem duplicação ou dados financeiros. Dez testes nativos de concorrência, 24 verificações do protocolo hospedado com identidade simulada e regressão local completa passaram. [Evidência e limites atuais](docs/RESULTADO_PROTOCOLO_REMOTO_I3.md). O modo remoto do aplicativo permanece **desabilitado por padrão**; a preparação local usa integração apenas no processo de desenvolvimento, sem `.env` real. A expiração preserva trabalho offline após associação; logout explícito bloqueia a visão e preserva pendências. Matrizes completas de sessão/isolamento, gateway, concorrência e dois aparelhos continuam pendentes. [Resumo vigente e limites](docs/STATUS_I3_LOCAL.md), [recuperação](docs/RECUPERACAO_I3.md), [inventário](docs/INVENTARIO_BASES.md).

No futuro modo de integração, a exportação I3 usa um formato separado para preservar recibos, cursor, conflitos e proveniência, sem sessão. O importador mínimo I2 não aceita essa cópia. Exportação não é prova de restauração; I4 permanece fora do escopo.

[Proteção operacional revisada em 27/10/2026](docs/PROTECAO_OPERACIONAL_I3.md): 12 testes de cópia/retomada da origem, download real após logout/reentrada sintéticos e 7 de dump/restauração administrativa local aprovados. A recuperação do arquivo JSON I3 após perda total do navegador e o ensaio administrativo hospedado continuam pendentes. Escrita financeira permanece bloqueada.

## Documentação

- [Plano aprovado](docs/PLANO_APROVADO.md) e [roadmap completo](docs/ROADMAP.md).
- [Arquitetura](docs/ARQUITETURA.md), [modelo de dados](docs/MODELO_DE_DADOS.md) e [regras financeiras](docs/REGRAS_FINANCEIRAS.md).
- [Contrato de sincronização](docs/SINCRONIZACAO.md) e [backup e restauração](docs/BACKUP_E_RESTAURACAO.md).
- [Segurança e RPC](docs/SEGURANCA_RPC.md), [custos e limites](docs/CUSTOS_E_LIMITES.md) e [referências](docs/REFERENCIAS_E_DECISOES.md).
- [Estado atual](docs/ESTADO_ATUAL.md) e [validação realizada](docs/VALIDACAO.md) registram o que foi efetivamente implementado e testado.
- [Diretrizes de interface](docs/DIRETRIZES_UI_UX.md) e [próxima etapa](docs/PROXIMA_ETAPA.md).
- [Plano de I3 aprovado com limites](docs/PLANO_INCREMENTO_3.md), [decisões e ações](docs/PENDENCIAS_INCREMENTO_3.md) e [fontes oficiais](docs/REFERENCIAS_INCREMENTO_3.md). Implementação local autorizada; serviços remotos, OAuth, publicação e dados reais exigem autorizações específicas.

`database/modelo_inicial.sql` é uma referência de desenho relacional. Não foi aplicado em PostgreSQL, não configura Supabase e não está pronto para implantação.

As especificações privadas originais, dados reais, arquivos de backup, comprovantes e segredos não devem integrar o histórico Git nem artefatos publicados. Este README e `docs/` descrevem somente decisões técnicas sanitizadas. Alterações remotas realizadas e seus limites estão no estado atual; novas configurações remotas, abertura financeira e publicação exigem aprovação específica.
