# Padrão visual e de trabalho do NEXO

Aprovado pelo proprietário em 26/12/2026. Vale para o NEXO Bank; o que fizer sentido vale também para o Nexo Listas. Complementa `DIRETRIZES_UI_UX.md` e `AGENTS.md`. Onde houver conflito sobre o visual do celular, vale este documento.

Desenhos de referência (valores inventados, não são cópia fiel do app final): `padrao/inicio.png`, `padrao/limites.png`, `padrao/cores.png`, `padrao/janelas.png`. Estilo inspirado em apps de finanças como o Pierre, sem usar marca ou imagens de terceiros.

## Visual
- Celular primeiro, com letra grande e botões fáceis de tocar.
- Tema escuro com verde-limão. O tema claro continua com as cores atuais e segue as mesmas regras.
- Cada tela: um número principal grande, depois o gráfico e a lista.
- Palavras simples: "Você tem", "Pode gastar".
- Profundidade por tons de cinza, sem sombra pesada nem degradê.
- Cantos e espaçamentos iguais (tokens existentes). Ícones Lucide, uma só família.
- Valores alinhados, com centavos nas telas finais (R$ 1.234,56).

## Cores (fonte canônica: `app/src/ui/design-tokens.css`)
- Fundo #0E0E10, cartão #151518, destaque #232329. Texto #F5F7FA, apoio #9AA0A6.
- Verde-limão #A6FF00: só ação, item escolhido e valor livre para gastar.
- Entrou #4ADE80. Perto do limite #FACC15. Passou #FF6B6B. Só para esses significados.
- Categorias têm cor e ícone fixos: Mercado #2DD4BF, Transporte #6C6CF5, Comida #FB923C, Lazer #EC4899, Saúde #22D3EE, Casa #A78BFA. Outras categorias precisam de regra de cor estável (definir na etapa 1).

## Animações (usar `motion.css` / `motion.tsx`, nos tempos do `AGENTS.md`)
- Entrada dos blocos em sequência curta; saldo e gastos contam até o valor; a rosca se desenha.
- Botão encolhe ao toque; o item escolhido desliza.
- "Certo" animado só depois de gravação confirmada.
- Títulos das abas (pedido do proprietário em 26/12/2026): manter os que cada tela tem, com destaque que desliza, ícone que dá um pulinho e conteúdo que entra pelo lado escolhido (`ui/tab-motion.tsx`, só no celular). Ele gosta de animações nesse tipo de elemento.
- Nada piscando. Com movimento reduzido, sem animações.

## Botões
- Um botão verde principal por tela.
- Estados: normal, tocando, "Salvando…", "Salvo". Toque repetido não grava duas vezes.
- Desabilitado diz o que falta.
- Apagar ou remover é vermelho e pede confirmação.

## Carregamentos
- Abertura: celeiro de José (Gênesis 41), grãos de ouro que viram o N, em tela cheia. Recargas: só o N iluminado. Substituem as barras e a lamparina a pedido do proprietário.
- Carregamento de só uma parte: barras cinzas no lugar, resto utilizável.
- Nunca mostrar zero ou valor falso enquanto carrega.
- Falha: uma frase e "Tentar de novo".

## Janelas
- Preencher: folha que sobe de baixo. Confirmar: janela no meio, "Voltar" à esquerda.
- Voltar do Android fecha. Com algo digitado, perguntar antes de descartar.
- O teclado não esconde o botão de salvar. Erro mantém a janela e o que foi digitado.
- Só a confirmação pode abrir sobre outra janela.

## Acréscimos
- Olhinho no topo para esconder os valores.
- Sinal discreto de "salvo na nuvem" ou "esperando envio".
- Testar cada tela com a letra do celular aumentada.
- Avisos com o app fechado: **etapa futura**; hoje não existem.

## Forma de trabalhar
1. Primeiro o desenho; montar só depois do "sim".
2. Nenhuma função some: listar antes e conferir depois.
3. Peças feitas uma vez e usadas em todas as telas.
4. Testar no tamanho de celular antes de mostrar.
5. Publicar só com autorização.
6. O que servir do Nexo Listas vem para o Bank.
7. Conversa longa: avisar e entregar o TXT de continuação.
8. Toda publicação sobe o número da versão em `app/package.json` e `package-lock.json` (pedido do proprietário em 26/12/2026), e a resposta informa o número novo.
