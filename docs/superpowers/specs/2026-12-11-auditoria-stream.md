# Auditoria da resposta chegando aos pedaços (card 108)

Data: 2026-12-11. Base: `origin/main` em `dcea4e3`. Cobre a lacuna deixada pelas auditorias 77 (`2026-12-10-auditoria-front.md`) e 88 (`2026-12-11-auditoria-desktop.md`): nenhuma das duas acompanhou uma resposta do orientador enquanto ela chega. Só estudo: nenhum código de produto foi alterado.

## Como foi feita

- Servidor com cofre fictício e orientador falso: `node packages/server/src/main.ts --port 47960 --web-dist apps/web/dist --data-dir .cache/vault-exemplo ... --tutor fake`. O orientador falso manda status, 3 pensamentos, 2 passos, uma ação e depois a resposta de teste (tabela, destaque, mermaid e svg) em pedaços de 24 caracteres a cada 120 ms, e um `text` final.
- Web: Chrome sem janela, pilotado por DevTools Protocol, em 1280×800 e no tamanho mínimo do desktop (960×600). Desktop: o app Electron do repositório com perfil e pasta fictícios (`--user-data-dir=.cache/desktop-perfil-108`, porta 47961, `--remote-debugging-port`), mesmos cenários. O Tino do Pablo (porta 47821 e perfil dele) não foi tocado.
- Telas: Conversa (`#/orientador`) e o chat da aula, que fica na tela Estudo (`#/estudo/sistemas-distribuidos?lesson=02-consistencia`, aberta pelo painel lateral da Aula). A Aula (`LessonScreen`) em si não tem chat.
- Cenários: conversa normal, parar com Esc no meio, erro do servidor no meio da resposta, queda da conexão no meio, e blocos ricos (tabela, código ts, mermaid) chegando aos pedaços com pausas. Os três últimos usam um fluxo NDJSON injetado no `fetch` da página, no mesmo formato que o servidor manda, para parar no ponto exato.
- Leitor de tela: o Narrador não foi ligado com áudio. Um `MutationObserver` na região `aria-live` registrou tudo o que foi acrescentado (é o que o Narrador recebe para ler). A cada 200 ms também foram gravados a distância até o fim da rolagem, o elemento com foco e o rótulo do botão de enviar. Os números saem de `mockups/108/web-_stream.json`, `min-_stream.json` e `desktop-_stream.json`.
- Movimento reduzido: o mesmo roteiro com `prefers-reduced-motion: reduce` emulado, lendo as animações computadas. Contraste: medido nas cores computadas.
- Prints em `C:\Users\Pablo\OpenBot\Shared\tino-time\mockups\108\` (fora do repositório). Abaixo, `mockups/108/<arquivo>`. Prefixo `web-` (1280×800), `min-` (960×600) e `desktop-` (Electron). Web e desktop deram os mesmos números em todos os cenários.

## Itens

### 1. A região viva relê a resposta inteira muitas vezes

- **Tela:** Conversa e Estudo (`apps/web/src/tutor/MessageList.tsx:110`, `MessageList.tsx:60`, `apps/web/src/tutor/activity/Activity.tsx:17`).
- **Passo a passo:** abrir a Conversa, mandar "Me explica funções puras" e esperar a resposta terminar, com o observador ligado na região `aria-live`.
- **Problema:** a lista inteira é `aria-live="polite"`, sem `aria-busy` nem `aria-relevant`. Para uma resposta de cerca de 600 caracteres, a região recebeu 83 acréscimos com cerca de 5.400 caracteres, umas 9 vezes o texto. Três causas: (1) `chatComponents` é memorizado pelo texto, então cada pedaço novo remonta os cartões Tabela, Destaque, Diagrama e Ilustração, que entram de novo inteiros; (2) no fim, o turno local é trocado pelas mensagens gravadas e a pergunta do usuário mais a resposta inteira entram mais uma vez; (3) o pensamento, os passos ("0,1 s") e o relógio de espera ("1", "2", "3"…, uma mudança por segundo) também estão dentro da região. Com o Narrador, isso vira leitura repetida e picotada.
- **Print:** `mockups/108/web-conversa-2-texto-chegando.png`, `mockups/108/web-conversa-4-fim.png`; contagem em `mockups/108/web-_stream.json` (`live`).
- **Gravidade:** alta (leitor de tela praticamente inutilizável durante a resposta).
- **Correção:** tirar o `aria-live` da lista e pôr uma região viva pequena e separada que anuncia só "O orientador está respondendo" e, no `done`, "Resposta pronta" (ou o texto final uma vez); `aria-busy="true"` no turno enquanto chega; relógio e pensamento fora de qualquer região viva. Teste no `MessageList.test.tsx` conferindo onde fica o `aria-live`.
- **Esforço:** M

### 2. A rolagem não acompanha o texto que chega

- **Tela:** Conversa e Estudo (`apps/web/src/tutor/TutorScreen.tsx:36`, `apps/web/src/study/StudyScreen.tsx:25`).
- **Passo a passo:** mandar uma mensagem e não tocar na rolagem enquanto a resposta chega.
- **Problema:** o efeito que rola até o fim depende de `entries.length`, `turn.text` e `turn.status`, mas não do rascunho (`turn.draft`), que é o que cresce a cada `text_delta`. A distância até o fim sai de cerca de 23 px e chega a 465 px durante a resposta; nos blocos ricos a tela fica parada em "Comparação rápida:" enquanto a tabela cresce abaixo da dobra. No fim, ainda sobra cerca de 100 px sem rolar, porque o diagrama mermaid desenha depois da rolagem. Igual no desktop e na janela mínima.
- **Print:** `mockups/108/web-conversa-2-texto-chegando.png`, `mockups/108/web-ricos-1-tabela-meio.png` (comparar com `web-ricos-1b-tabela-meio-rolada.png`), `mockups/108/min-conversa-2-texto-chegando.png`.
- **Gravidade:** alta (quem não rola à mão não vê a resposta chegar).
- **Correção:** incluir `turn?.draft` nas dependências, mas só rolar se o usuário já estava perto do fim (para não roubar a rolagem de quem subiu para reler). Para o diagrama, rolar de novo quando o bloco terminar de desenhar, ou um `ResizeObserver` no fim da lista com a mesma condição.
- **Esforço:** P

### 3. Parar apaga a resposta parcial, sem aviso

- **Tela:** Conversa (`apps/web/src/tutor/chat-turns.ts:51` e `:62`, `apps/web/src/tutor/Composer.tsx:21`).
- **Passo a passo:** mandar uma mensagem e apertar Esc (ou o botão Parar) com a resposta pela metade.
- **Problema:** com o pedido abortado, o turno local é apagado logo depois de recarregar a conversa. O texto parcial some na hora e só fica a bolha do usuário, sem nenhum "Interrompido" e sem Refazer. Com o orientador falso, o servidor ignora o aborto e termina a resposta: ela aparece inteira uns 6 s depois e também depois de recarregar a página, o que confunde ("parei e veio mesmo assim"). Esc funciona dentro do campo de texto e o rótulo do botão troca entre "Parar" e "Enviar", o que está certo.
- **Print:** `mockups/108/web-parar-1-antes-do-esc.png`, `mockups/108/web-parar-2-logo-depois.png`, `mockups/108/web-parar-3-seis-segundos.png`, `mockups/108/web-parar-4-recarregada.png`.
- **Gravidade:** média.
- **Correção:** ao parar, manter o texto parcial com uma nota "Resposta interrompida" e Refazer, em vez de apagar. Se o servidor com o orientador real também segue gravando depois do aborto, isso é do servidor (`chat-turn.ts`) e precisa de decisão do Líder; ver "O que ficou de fora".
- **Esforço:** M

### 4. Erro do servidor no meio: o texto parcial some e a mensagem diz "não respondeu"

- **Tela:** Conversa (`apps/web/src/tutor/MessageList.tsx:76`; o servidor manda `error` e depois `done` com texto vazio, `packages/server/src/usecases/chat-turn.ts`).
- **Passo a passo:** fluxo injetado: pensamento, metade da resposta (com uma linha de tabela incompleta), evento `error` com "O orientador falhou no meio da resposta.", depois `done`.
- **Problema:** no evento de erro, o texto parcial e o erro aparecem juntos, mas o erro fica abaixo da dobra (item 2). Depois do `done`, o texto parcial some e sobra só "O orientador não respondeu: erro inesperado. A sessão de hoje continua disponível." com Copiar e Refazer. "Não respondeu" está errado quando ele respondeu metade, e a mensagem do servidor não aparece. Na queda de conexão o comportamento é outro: o parcial fica na tela com "sem conexão com o serviço" e Refazer. Os dois caminhos deveriam se parecer.
- **Print:** `mockups/108/web-erro-1-parcial.png`, `mockups/108/web-erro-2-evento-de-erro.png`, `mockups/108/web-erro-3-depois-do-done.png`, `mockups/108/web-queda-2-depois-da-queda.png`.
- **Gravidade:** média.
- **Correção:** na tela, quando houver texto parcial, manter o parcial e trocar a frase por "A resposta parou no meio: <motivo>." com Refazer, igual ao caminho da queda. Gravar o parcial no servidor muda `chat-turn.ts` além da tela: precisa de decisão do Líder; a parte da tela pode ir sozinha usando o turno local.
- **Esforço:** M

### 5. Animações e relógio não respeitam movimento reduzido

- **Tela:** Conversa e Estudo (`apps/web/src/tutor/activity/Activity.module.css:54` e `:136`, cursor em `apps/web/src/tutor/MessageList.module.css:43`).
- **Passo a passo:** emular `prefers-reduced-motion: reduce` e mandar uma mensagem.
- **Problema:** o brilho do pensamento (shimmer), o ícone girando e o cursor piscando seguem iguais com movimento reduzido. Não existe `prefers-reduced-motion` em nenhum arquivo de `apps/web/src`.
- **Print:** `mockups/108/web-ricos-0-pensando.png`; medição em `mockups/108/web-_stream.json` (`motion`).
- **Gravidade:** baixa (incômodo para quem pediu menos movimento; nada quebra).
- **Correção:** um bloco `@media (prefers-reduced-motion: reduce)` que desliga shimmer, giro e piscar (texto fixo na cor `--text-secondary`, cursor parado).
- **Esforço:** P

### 6. Código chegando: não rola pelo teclado, não tem Copiar, e o cursor cai solto nos cartões

- **Tela:** Conversa (`apps/web/src/tutor/rich/chat-components.tsx`).
- **Passo a passo:** fluxo injetado com um bloco ```ts com uma linha longa, uma tabela e um mermaid, pausando no meio de cada um.
- **Problema:** o `<pre>` do código passa da largura (1027 px de conteúdo em 610 px), tem `overflow-x: auto`, mas `tabIndex=-1`: quem usa só teclado não consegue rolar para ler o fim da linha. Bloco de código comum não tem botão Copiar (os cartões Tabela e Diagrama têm). Enquanto chega, o cursor piscando aparece sozinho numa linha dentro do cartão da tabela e do código. Tabela linha a linha e o "Desenhando…" do diagrama funcionam bem.
- **Print:** `mockups/108/web-ricos-1b-tabela-meio-rolada.png`, `mockups/108/web-ricos-2b-codigo-meio-rolada.png`, `mockups/108/web-ricos-3b-diagrama-meio-rolada.png`, `mockups/108/web-ricos-4-fim.png`.
- **Gravidade:** baixa.
- **Correção:** `tabIndex={0}` com `aria-label` ("Código ts") no `<pre>` que rola; Copiar no cabeçalho do bloco de código, igual aos cartões; cursor (`MessageList.module.css:43`, `:last-child::after`) só quando o último filho é texto, não cartão.
- **Esforço:** P

### 7. Janela mínima: o campo de mensagem ocupa um quarto da altura

- **Tela:** Conversa no tamanho mínimo do desktop (960×600).
- **Passo a passo:** abrir a Conversa a 960×600 e mandar uma mensagem.
- **Problema:** campo mais a linha de atalhos ocupam cerca de 150 dos 600 px; o campo tem cerca de 95 px com uma linha só. Sobram cerca de 390 px para ler a resposta, e somado ao item 2 o texto novo fica quase sempre fora da vista.
- **Print:** `mockups/108/min-conversa-2-texto-chegando.png`, `mockups/108/min-ricos-1-tabela-meio.png`.
- **Gravidade:** baixa.
- **Correção:** campo começando com uma linha e crescendo com o texto; esconder a linha de atalhos abaixo de 700 px de altura.
- **Esforço:** P

### O que está bem

- Foco: fica no campo de mensagem durante e depois da resposta; o contorno de foco é a cor de destaque, 1 px sólido, visível.
- Contraste: `--text-secondary` (#9A8E81) dá 5,93:1 sobre o fundo e 5,73:1 sobre `--surface-2`. Isso cobre a mensagem de erro, o pensamento, o relógio e "Desenhando…". Tudo passa de 4,5:1.
- Tab a partir do campo vazio vai para o corpo, a barra lateral e o histórico do começo; chegar à última resposta pelo teclado exige passar o histórico todo. Fica como observação, sem card: o "Pular para o conteúdo" do card 86 resolve a maior parte.

## Ordem recomendada (até 6 cards)

1. **Rolagem acompanha a resposta** (item 2), P. O mais visível e o mais barato; também faz o erro do item 4 aparecer.
2. **Região viva enxuta** (item 1), M. Maior ganho para leitor de tela.
3. **Erro no meio mantém o parcial** (item 4, só a parte da tela), M.
4. **Parar mantém o parcial com "Interrompido"** (item 3, só a parte da tela), M. Pode ir junto com o 3 se o mesmo dev pegar: mexem no mesmo `chat-turns.ts`.
5. **Movimento reduzido** (item 5), P.
6. **Código rolável e copiável, cursor fora dos cartões** (item 6), P. O item 7 (janela mínima) pode entrar neste card ou ficar para depois.

## O que ficou de fora

- **Parar com o orientador real:** o orientador falso ignora o aborto, então não deu para ver se o real para de verdade ou se segue gravando a resposta depois do Esc. Rodar o orientador real gasta modelo pago e não foi feito. Vale um teste manual curto do Pablo antes do card 4 acima.
- **Gravar o parcial no servidor** (itens 3 e 4): muda `packages/server` além da tela; precisa de decisão do Líder.
- **Narrador com áudio:** não foi ligado (afetaria a máquina inteira). O item 1 vem do que entra na região viva, não do que o Narrador falou.
- **Aula:** a `LessonScreen` não tem chat; o chat da aula é a tela Estudo, que usa o mesmo `MessageList` e o mesmo `Composer` e deu o mesmo resultado (`mockups/108/web-estudo-1-chegando.png`, `web-estudo-2-fim.png`).
- **Janela que nasce minimizada, `--hidden` e `web/dist` ausente:** ficam para o card 109.
