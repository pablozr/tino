# Auditoria: um dia de estudo em alto contraste emulado (card 156)

Data: 2026-12-11. Base: `origin/main` em `9562645`, já com os cards 143, 144, 147 e 148. Segue a auditoria 142 (`2026-12-11-auditoria-alto-contraste.md`), agora como um dia de estudo do começo ao fim, e não tela por tela. Os diagramas da aula ficam de fora porque já foram tratados nos cards 145 e 147.

## Como foi feita

- O app web foi servido por `packages/server` com `--tutor fake`, numa porta própria e com um cofre fictício (`Sistemas distribuídos`, aula `04-replicacao`, dois cartões de revisão). O Tino do Pablo, o perfil dele e o desktop não foram abertos.
- Usei o Chrome sem janela (CDP), em 960×600. O alto contraste foi emulado com `Emulation.setEmulatedMedia` (`forced-colors: active`) em dois temas: **escuro** (`prefers-color-scheme: dark`) e **claro** (`light`). O alto contraste do Windows **não** foi ligado.
- O roteiro de um dia, com cofre novo em cada tema:
  1. Hoje: tela, uma volta de Tab e `j` para escolher a linha.
  2. Aula: topo, meio e fim, mais uma volta de Tab.
  3. Diagrama ampliado.
  4. Exercício: escolher a opção, focar o campo "Por quê?", enviar e ver a correção e a resposta esperada.
  5. Revisão: cartão de seleção, foco na certeza, correção, cartão de texto e resumo.
  6. Orientador: vazio, uma volta de Tab, foco na caixa, enviar uma mensagem e ver a resposta.
- A cada passo o script mediu:
  - botões e campos sem borda;
  - estados que só mudam o fundo;
  - SVG com cor própria abaixo de 3:1;
  - o contorno do foco.
  Os casos suspeitos foram conferidos nos prints.
- Os prints ficam em `C:\Users\Pablo\OpenBot\Shared\tino-time\mockups\156\`, fora do repositório; abaixo aparecem como `mockups/156/<arquivo>`. O nome segue `<tema>-<passo>-<ponto>.png`. As medidas estão em `_escuro-156.json` e `_claro-156.json`.

## Itens

### 1. Botão principal: o texto some

- **Tela:** o dia inteiro.
  - "Começar" (Hoje).
  - O botão de seguir no fim do exercício (Aula).
  - "Próximo cartão" e "Ver resumo" (Revisão).
  - "Voltar ao Hoje" (resumo).
  - Os outros `variant="primary"`: `board/SaveInterest.tsx`, `lesson/FollowUpQuestion.tsx`, `today/TodayEmpty.tsx`.
  - Código: `ui/Button.module.css:31` (`.primary`) e `:43` (`.primary kbd`).
- **Problema:** o card 144 trocou `--accent` por `Highlight` no modo forçado. O fundo do botão principal passou a ser uma cor do sistema e o navegador o mantém: ciano no escuro, roxo no claro. O texto é forçado e ganha a "placa" de leitura do Chrome, que tem a cor do fundo da página. No escuro fica texto preto sobre placa preta; no claro, branco sobre branco. Sobram só retângulos no lugar de "Começar Enter" e "Próximo cartão Enter". O botão que leva adiante em cada passo do dia fica sem nome visível. É o item mais grave desta auditoria.
- **Print:**
  - `mockups/156/escuro-02-hoje-j-linha.png` e `mockups/156/claro-02-hoje-j-linha.png` ("Começar").
  - `mockups/156/claro-10-exercicio-corrigido.png` (fim do exercício).
  - `mockups/156/claro-15-revisao-corrigida.png` ("Próximo cartão").
  - `mockups/156/escuro-17-revisao-resumo.png` ("Voltar ao Hoje").
- **Correção:** no bloco `@media (forced-colors: active)` de `ui/Button.module.css`, dar ao `.primary` `forced-color-adjust: none; background: Highlight; color: HighlightText`. Isso mantém o destaque e tira a placa. O `kbd` de dentro passa a usar `background: transparent; border: 1px solid HighlightText`. A outra saída é voltar o principal a `ButtonFace`/`ButtonText` no modo forçado, mas aí ele perde o destaque. Um teste de CSS que procure `forced-color-adjust` no `.primary` evita que o problema volte.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 2. Barra lateral: o anel de progresso do curso atual some

- **Tela:** a barra lateral, durante a aula, o exercício e a revisão, quando o curso é a tela atual. Código: `layout/SidebarCourse.tsx:24-29` e `layout/Sidebar.module.css:334-345`.
- **Problema:** a linha atual ganha fundo `Highlight` (card 143). O anel pinta o progresso com `var(--accent-text)`, que vira `Highlight`, ou seja, a mesma cor do fundo. O trilho (`--border-strong`, `GrayText`) fica fraco. O que sobra do anel é um risco solto à esquerda do nome. Nos itens que não são a tela atual o anel aparece bem. O progresso também está escrito em texto ("3 h" e a lista de aulas), então a informação não se perde. É só ruído visual.
- **Print:** `mockups/156/claro-11-exercicio-rubrica.png` e `mockups/156/escuro-16-revisao-texto.png` (canto superior esquerdo, "Sistemas distribuídos").
- **Correção:** no mesmo bloco de `Sidebar.module.css`, dentro de `[aria-current="page"]`, redefinir `--accent-text`, `--ok` e `--border-strong` como `HighlightText`. Assim o SVG herda uma cor que contrasta com o fundo.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 3. Orientador: botão de enviar desligado parece ligado

- **Tela:** Orientador, caixa de mensagem vazia. Código: `tutor/Composer.module.css:47-70`.
- **Problema:** `.send` usa `background: var(--accent)` (que vira `Highlight`) e, desligado, só `opacity: 0.4`. No modo forçado o desligado vira um quadrado roxo-claro ou ciano-escuro com a seta clara. Não há o `GrayText` que o sistema usa para "indisponível". A WCAG não exige contraste de controle desligado, então não é falha, mas destoa dos outros botões. Não há texto ao lado; o nome "Enviar" está só no `aria-label`.
- **Print:** `mockups/156/claro-21-orientador-caixa-foco.png`, `mockups/156/escuro-22-orientador-resposta.png`
- **Correção:** no modo forçado, dar a `.send` `forced-color-adjust: none; background: Highlight; color: HighlightText`, e a `.send:disabled` `background: Canvas; color: GrayText; border: 1px solid GrayText; opacity: 1`. Pode ir junto com o item 1.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

## Ordem recomendada

1. **Texto do botão principal** (item 1). P. Ele some em todos os passos do dia.
2. **Enviar desligado** (item 3). P. Mesmo tipo de regra; cabe no mesmo PR.
3. **Anel do curso atual** (item 2). P. É só ruído visual.

Os três cabem num PR só de CSS. Fora do modo forçado nada muda, então a prova é feita com prints antes e depois no modo forçado e iguais no modo normal.

## Já coberto (conferido nos prints)

- **Hoje:**
  - As linhas da sessão (botões desde o card 148) têm separadores.
  - A linha escolhida com `j` ganha contorno nos dois temas (`*-02-hoje-j-linha.png`).
  - A tela atual na barra lateral aparece em `Highlight`.
- **Aula:**
  - "Nesta aula" aparece como links sublinhados.
  - "Ampliar", "Copiar" e as setas de passo têm borda.
  - Código e código no texto têm borda.
  - O diagrama ampliado segue o tema (card 147, `*-06-aula-diagrama-ampliado.png`).
  - Na volta de Tab (30 paradas) o foco aparece sempre.
- **Exercício:**
  - A opção escolhida troca o ícone (círculo com ponto) e não só a cor.
  - Depois de corrigido, aparecem ícone e texto ("Sua escolha · certa", "Atendido").
  - O campo "Por quê?" mostra o contorno do foco (`*-09-exercicio-campo-foco.png`).
- **Revisão:**
  - Cartão, opções, botões de certeza com borda, "Não sei Ctrl .", o anel do resumo e "Certa" / "Nota 0" em texto.
  - O título do resumo recebe o foco sem contorno de propósito: é o `h2` com `tabindex=-1` do card 148, que só serve de ponto de leitura.
- **Orientador:**
  - A caixa de mensagem mostra o contorno duplo no foco (card 143), nos dois temas.
  - "Copiar" e "Refazer" das mensagens têm borda.
  - "Lendo perfil / plano / hoje" aparecem como etiquetas com borda.
- **Falsos positivos da medição:**
  - O script marcou o `textarea` do orientador como "foco sem contorno" porque o contorno fica na moldura em volta (`.composer:focus-within`). Os prints `*-foco-tab.png` mostram o contorno.
  - O estado `aria-checked` "igual ao irmão" vem de o ícone ter o mesmo número de traços; o desenho muda.
  - Os SVG "com contraste 1:1" são ícones `currentColor` dentro de itens em `Highlight` (logo, "Hoje", "Conversa"), visíveis no print.

## O que ficou de fora

- **Diagramas e ilustrações da aula e do orientador:** são `<img>`, tratados nos cards 145 e 147. A ilustração de exemplo do `--tutor fake` ("Exemplo") continua com fundo escuro fixo no tema claro.
- **Temas reais do Windows** (Aquático, Deserto etc.) e o desktop (Electron): foram feitos só com a emulação do Chrome, com a paleta padrão. Falta a conferência no alto contraste real do Windows, anotada no card 147.
- **Quadro, Trilha e Estudo:** não fazem parte do dia de estudo pedido; a auditoria 142 cobre essas telas.
- **Leitor de tela:** não foi ouvido.
