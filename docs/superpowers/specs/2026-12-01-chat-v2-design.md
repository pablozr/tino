# Chat v2: painéis flutuantes, atividade ao vivo e respostas ricas

Status: implementado em 2026-12-01; baseline dos evals pendente.

Mockup aprovado: `docs/design/mockups/estudo-chat-v2.html`, direção **B · Painéis flutuantes**.

## Por quê

O app funciona, mas o visual é simples demais para o uso diário, e o chat não mostra o que o orientador está fazendo enquanto responde. Referência de acabamento: apps de chat com agente recentes (por exemplo T3 Code), sem copiar nenhum deles.

## Objetivos

1. **Visual B no app inteiro.** O chat (Conversa e estudo) e o painel lateral viram cartões arredondados com borda e sombra leve sobre um fundo mais escuro; a barra lateral fica solta no fundo. Barra de rolagem fina, no tema. Campo de mensagem em cartão, com os chips de contexto dentro dele.
2. **Barra lateral com muitos estudos.** Estudos ordenados pela última atividade, com anel de progresso e tempo relativo ("2 h", "ontem"); o estudo aberto mostra a aula atual e a próxima logo abaixo; só os 6 primeiros aparecem e o resto fica atrás de "Mais N estudos"; o menu "⋯" do estudo permite **arquivar e desarquivar**; os arquivados ficam num grupo recolhido no fim. Um curso concluído nunca é arquivado sozinho.
3. **Atividade ao vivo no chat.** Enquanto o orientador responde: um bloco "Pensando…" com cronômetro, o pensamento resumido em itálico e cada ferramenta como um passo (girando, depois check e tempo). Ao terminar, o bloco se recolhe em "Pensou por N s · leu N arquivos" e pode ser reaberto. O texto chega token a token, com cursor. O botão de enviar vira parar.
4. **Respostas ricas.** O orientador pode usar na resposta: tabelas, destaque (callout), diagramas em Mermaid e SVG simples. O app desenha cada um num cartão com cabeçalho (ampliar, copiar). Depois da resposta: hora e botões copiar e refazer.

## Fora do escopo

- Renomear, fixar e excluir estudo (o menu só tem arquivar/desarquivar por enquanto).
- HTML ou scripts livres na resposta (exigiria iframe isolado).
- Sugestões de próxima pergunta como botões.
- Direção A.

## Anti-objetivos (o que torna isso um fracasso mesmo funcionando)

- Cara de "AI slop": emojis, degradês decorativos, números inventados, textos de efeito. **Só ícones SVG** do conjunto do app (`apps/web/src/ui/icons.data.ts`), nunca emoji.
- SVG vindo do modelo renderizado sem sanitização.
- Mostrar o pensamento bruto completo: mostrar o resumo que o SDK entrega, em texto menor.
- O app calcular números no lugar do orientador, ou o orientador inventar progresso.

## Restrições do projeto

- zod em todo dado novo (eventos do stream, campo de arquivado, blocos), schemas em `packages/core`.
- Código agrupado por assunto dentro de cada pacote; sem helpers sem segundo uso.
- Mudar o prompt do orientador muda a impressão digital dos evals: `check:evals` vai pedir baseline nova (rodada ao vivo, decidida à parte).
- Não editar `dados/` à mão.

## Abordagens consideradas

- **A · Plano refinado:** o layout atual com mais acabamento. Mais barato, mas muda pouco a sensação. Não escolhida.
- **B · Painéis flutuantes:** escolhida pelo usuário.
- Para os desenhos: **blocos especiais desenhados pelo app** (escolhida) contra **HTML livre em iframe** (mais poderoso, mais risco e mais trabalho; fica para depois).
