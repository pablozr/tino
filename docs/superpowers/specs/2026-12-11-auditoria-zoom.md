# Auditoria com zoom 200% e texto 150% na janela mínima (card 135)

Data: 2026-12-11. Base: `origin/main` em `477991c`. Complementa as auditorias 77 (`2026-12-10-auditoria-front.md`) e 128, que mediram 1280×800 e 960×600 com zoom 100%.

## Como foi feita

- App web servido por `packages/server` com o cofre de exemplo (dados fictícios) e `--tutor fake`, numa porta própria. O Tino do Pablo, o perfil dele e o desktop não foram abertos.
- Janela mínima do desktop: 960×600 (`apps/desktop/src/window/main-window.ts`). Emulada no Chrome sem janela (CDP, `Emulation.setDeviceMetricsOverride`) em três modos:
  - **base:** 960×600, escala 1 (referência).
  - **z200:** zoom 200%, o que deixa 480×300 px de CSS (escala 2). No desktop, Ctrl + sobe meio nível por toque (`zoom-keys.ts`); o nível 4 dá 207%, o mais perto de 200%.
  - **t150:** texto do Windows em 150%, emulado como a página inteira em 150% (640×400 px de CSS, escala 1,5). É o pior caso: se o Electron aumentar só a fonte, o resultado fica entre o base e este.
- Telas: Hoje (vazio e com sessão fictícia), Quadro, Conversa, Estudo (conversa com a trilha ao lado), Trilha (mapa), Aula e Revisão (com sessão fictícia de dois cartões).
- Em cada tela e modo: rolagem horizontal da página e de painéis (WCAG 1.4.10), elementos que saem da janela, textos cortados, controles sobrepostos, barras fixas e uma volta de Tab do topo, checando se o foco fica visível e não coberto.
- Prints em `C:\Users\Pablo\OpenBot\Shared\tino-time\mockups\135\` (fora do repositório). Abaixo, `mockups/135/<arquivo>`. Nome: `<tela>-<modo>-<n>-<ponto>.png`; `s-` = com sessão fictícia; `pr79-` = build do PR #79. Medidas em `_135.json`, `_s-135.json` e `_pr79-135.json`.

No base (960×600, 100%) só o item 7 aparece. O resto só quebra com zoom ou texto maior.

## Itens

### 1. Estudo: a conversa some e a página rola para o lado

- **Tela:** Estudo (`study/StudyScreen.module.css`, `study/StudyAside.module.css:2`).
- **Problema:** a trilha ao lado tem largura fixa (`flex: 0 0 280px`) e a conversa encolhe até sumir. Em z200 a conversa fica com 0 px de largura e a trilha passa da borda direita: a página rola 56 px para o lado e o Tab leva o foco para aulas fora da tela. Em t150 a conversa fica com ~100 px e a caixa de mensagem mostra uma letra por linha.
- **Print:** `mockups/135/estudo-z200-1-topo.png`, `mockups/135/estudo-t150-1-topo.png`
- **Correção:** com pouco espaço (ex.: largura útil abaixo de ~720 px), empilhar: conversa em cima, trilha como bloco recolhível embaixo (ou atrás de um botão "Trilha"). Dar `min-width` à conversa para ela nunca ficar menor que a caixa de mensagem.
- **Esforço:** M
- **Prompt/agente:** não mexe. Só `apps/web`.

### 2. A barra lateral não recolhe e come metade da janela

- **Tela:** todas (`layout/Sidebar.module.css:6`, `width: 220px`).
- **Problema:** em z200 a barra lateral ocupa 220 de 480 px. Todo o resto (aula, quadro, revisão) fica numa coluna de ~210 px, e é daí que vêm os títulos em três linhas e os cortes dos itens 3, 5 e 6.
- **Print:** `mockups/135/hoje-z200-1-topo.png`, `mockups/135/aula-z200-1-topo.png`
- **Correção:** abaixo de ~640 px de largura, recolher a barra para só ícones (com nome no `aria-label`, como já está nos links) ou para um botão "Menu" que abre a lista por cima. Mesmo comportamento por teclado; o "Pular para o conteúdo" continua o primeiro Tab.
- **Esforço:** M
- **Prompt/agente:** não mexe. Só `apps/web`.

### 3. Quadro: colunas com uma letra por linha e títulos um sobre o outro

- **Tela:** Quadro (`board/BoardScreen.module.css:36`, `board/BoardLane.module.css:22`).
- **Problema:** as quatro colunas (`repeat(4, minmax(0, 1fr))`) não mudam com a largura. Em z200 "Guardado", "A fazer", "Esta semana" e "Feito" ficam sobrepostos, o botão "Assunto" fica coberto por eles quando recebe foco, e os cartões quebram uma letra por linha ("R e p l i c a…"). Em t150 os cartões quebram no meio da palavra ("Replica / ção").
- **Print:** `mockups/135/quadro-z200-4-foco-problema.png`, `mockups/135/quadro-t150-1-topo.png`
- **Correção:** com pouco espaço, uma coluna por vez: cada faixa vira uma lista com o nome da coluna como subtítulo ("A fazer · 2") em cima dos cartões, em vez da grade de quatro. Ex.: `grid-template-columns: repeat(auto-fit, minmax(160px, 1fr))` nas duas grades, com o cabeçalho repetido por coluna.
- **Esforço:** M
- **Prompt/agente:** não mexe. Só `apps/web`.

### 4. Barras de título encolhem e o conteúdo passa por baixo da linha

- **Tela:** Conversa, Quadro, Aula (`layout/TopBar.module.css:6`, `lesson/LessonScreen.module.css:10`).
- **Problema:** a barra tem `min-height: 44px` e quebra linha (`flex-wrap`), mas é item de uma coluna flex que pode encolher. Com zoom ela encolhe para 44 px e o que quebrou vaza: na Conversa o chip "hoje" cai em cima do texto; no Quadro a linha da barra corta "Assunto / Sem faixas"; na Aula o título "04 · Replicação com líder" atravessa a linha e cobre "Por quê?".
- **Print:** `mockups/135/conversa-z200-1-topo.png`, `mockups/135/quadro-t150-1-topo.png`, `mockups/135/aula-z200-3-fim.png`
- **Correção:** `flex: none` (ou `flex-shrink: 0`) nas duas barras. Uma linha de CSS em cada. Conferido no navegador em z200: a barra passa a ter a altura do conteúdo (Conversa 61→82 px, Quadro 43→138 px, Aula 43→59 px) e nada vaza.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 5. Hoje: título da sessão não quebra e o painel rola para o lado

- **Tela:** Hoje com sessão (`today/SessionList.module.css:14`).
- **Problema:** o título do item tem `white-space: nowrap`. Em z200 "Revisar replicação com líder" empurra a linha e o painel inteiro ganha rolagem horizontal (224 de 325 px visíveis); o tempo "20" e o ícone ficam fora. Em t150 o subtítulo "2 cartões" vira "2." e "5 min" quebra em duas linhas.
- **Print:** `mockups/135/s-hoje-z200-1-topo.png`, `mockups/135/s-hoje-t150-1-topo.png`
- **Correção:** deixar o título quebrar (`white-space: normal; min-width: 0`) e, com pouco espaço, levar subtítulo e minutos para uma segunda linha em vez de cortar. `5 min` com `white-space: nowrap`.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 6. Revisão: cabeçalho com altura fixa, "Cartão 1 de 2" em cima de "Hoje"

- **Tela:** Revisão (`review/ReviewScreen.module.css:6` e `:24`).
- **Problema:** o cabeçalho tem `height: 44px` fixo. Em z200 "Cartão 1 de 2" quebra em duas linhas e cai em cima do link "Hoje"; o Tab chega em "Hoje" coberto. Em t150 o título "Revisar replicação com líder" vira "Revisar…" (corte com reticências, sem como ler o resto).
- **Print:** `mockups/135/s-revisao-z200-1-topo.png`, `mockups/135/s-revisao-t150-1-topo.png`
- **Correção:** `min-height` no lugar de `height`, `flex-wrap: wrap`, e título que quebra em vez de cortar. Mesmo visual a 100%.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 7. Aula: rolagem fantasma da página inteira (também a 100%)

- **Tela:** Aula com nota de rodapé (`app/App.module.css:22`, `.panel`).
- **Problema:** o título escondido das notas (`h2.sr-only`, "Footnotes" na main, "Notas" no PR #79) é `position: absolute` e o painel não é posicionado. O título fica preso ao `#root`, na altura do fim da aula, e a página ganha uma segunda barra de rolagem: 3068 px a mais em 960×600, 6674 px em z200. Rolar ali (roda do mouse fora do painel, ou Page Down sem foco) mostra uma tela vazia.
- **Print:** `mockups/135/aula-base-1-topo.png` (barra da direita, fora do painel), `mockups/135/aula-z200-1-topo.png`
- **Correção:** `position: relative` no `.panel` (ou em `.sr-only`, `top: 0`), para o título escondido ficar dentro do painel que rola. Conferido no navegador: com `position: relative` no `.panel`, a sobra cai de 6674 px para 0 em z200. Teste: `document.documentElement.scrollHeight === innerHeight` na aula.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 8. Aula: barra fixa ocupa um terço da altura com zoom

- **Tela:** Aula (`lesson/LessonScreen.module.css:1`, `position: sticky`).
- **Problema:** em z200 o caminho "Sistemas distribuídos › 04 · Replicação com líder" quebra em três linhas e, por ser fixo no topo, fica sempre visível: ~104 de 282 px do painel. Sobra pouco para ler a aula (WCAG 1.4.10 pede que o conteúdo caiba sem perder função; aqui cabe, mas apertado).
- **Print:** `mockups/135/aula-z200-2-meio.png`
- **Correção:** em janela baixa (`@media (max-height: 400px)`), barra sem `sticky`; ou mostrar só o título da aula, com o curso no texto do link de voltar.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 9. Trilha: barra de rolagem horizontal de 2 px no mapa

- **Tela:** Trilha (mapa de conceitos).
- **Problema:** em z200 o quadro do mapa tem 226 px de conteúdo em 224 px e mostra uma barra de rolagem horizontal que não leva a nada. O mapa em si se ajusta bem: sem corte e sem rolagem da página.
- **Print:** `mockups/135/mapa-z200-1-topo.png` (barra no rodapé do painel)
- **Correção:** `overflow-x: hidden` no quadro que rola o mapa, ou descontar a borda/padding da largura do SVG.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

## Ordem recomendada

1. **Barras de título que encolhem** (item 4). P. Uma linha em cada barra; tira três sobreposições.
2. **Estudo: conversa some** (item 1). M. É a única tela que perde a função principal e rola a página para o lado.
3. **Barra lateral que recolhe** (item 2). M. Resolve a raiz da falta de espaço em todas as telas.
4. **Quadro em uma coluna** (item 3). M.
5. **Rolagem fantasma da aula** (item 7). P. Aparece até a 100%.
6. **Hoje: linha da sessão** (item 5). P.
7. **Revisão: cabeçalho** (item 6). P.
8. **Barra da aula em janela baixa** (item 8). P.
9. **Mapa: 2 px** (item 9). P.

Os itens 4, 5, 6, 7 e 9 cabem num PR só de CSS. Os itens 1, 2 e 3 mudam a disposição da tela e pedem prints de antes/depois cada um.

## Já coberto

- **Tabelas da aula com uma letra por linha** em t150 e z200 (`mockups/135/aula-t150-2-meio.png`): o PR #79 (card 129) troca a quebra das células e a tabela passa a rolar dentro do próprio quadro, que é a exceção aceita pela 1.4.10 (`mockups/135/pr79-aula-t150-2-meio.png`).
- **Blocos de código** rolam dentro do próprio quadro, com foco pelo teclado: exceção aceita.

## O que ficou de fora

- **Texto do Windows em 150% no app de verdade:** emulado como escala da página inteira. Se o Electron aplicar só à fonte, os números ficam entre o base e o t150; não abri o desktop com essa configuração (mudaria a máquina inteira).
- **Leitor de tela com zoom:** não ouvi; a volta de Tab conferiu só foco visível e não coberto.
- **Conversa com resposta longa e cartões ricos com zoom:** só o que já estava no cofre de exemplo (Estudo tem tabela, diagrama e ilustração; ficam presos no item 1).
