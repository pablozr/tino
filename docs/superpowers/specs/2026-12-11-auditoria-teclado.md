# Auditoria: um dia de estudo só com teclado (card 146)

Data: 2026-12-11. Base: `origin/main` em `f1f5e0e`. Mesmo formato da auditoria 142 (`2026-12-11-auditoria-alto-contraste.md`). Só estudo: nenhum código de produto foi alterado.

## Como foi feita

- App web servido por `packages/server` com uma cópia do cofre de exemplo (dados fictícios) e `--tutor fake`, numa porta própria. O Tino do Pablo, o perfil dele e o desktop não foram abertos.
- Ajustes só na cópia fictícia do cofre: a sessão de hoje ganhou a aula "Replicação com líder" antes da revisão dela, e a aula ganhou três cartões (`c1` seleção, `c2` e `c3` texto) para a revisão poder ser respondida. Sem os cartões no frontmatter, o servidor recusa a resposta com 409 ("Este cartão não está na revisão de hoje."), porque a sessão de exemplo cita cartões que a aula não tem.
- Chrome sem janela (CDP) na janela mínima do desktop, 960×600. Teclas enviadas com `Input.dispatchKeyEvent`, como um teclado de verdade; nenhum clique. Depois de cada tecla, um script lê quem tem o foco, se o anel aparece e se algum aviso (`role="status"`, `aria-live`) mudou.
- Caminho do dia, nesta ordem: Hoje → começar a sessão → aula (nota de rodapé, ampliar diagrama, copiar código, índice "Nesta aula") → exercício (opção, porquê, confiança, resposta esperada, concluir) → revisão (cartão de seleção, cartão de texto, resumo) → mapa da trilha → orientador (perguntar e parar a resposta com Esc).
- Também uma volta de Tab em cada tela (Hoje, Aula, Revisão, Estudo, Trilha, Conversa, Quadro) para contar paradas e achar atalhos sem aviso.
- Prints em `C:\Users\Pablo\OpenBot\Shared\tino-time\mockups\146\` (fora do repositório). Abaixo, `mockups/146/<arquivo>`. Medidas em `_fluxo146.json` (o caminho) e `_explora146.json` (as voltas de Tab).

Nenhum item mexe em prompt, modelo, agente, servidor, evals ou formato do cofre: todos ficam em `apps/web/src`.

## Custo em teclas

Teclas de navegação por passo (texto digitado fora da conta: 132 letras nos passos 7, 13 e 16).

| Passo | O que | Teclas | Foco no fim |
| --- | --- | --- | --- |
| 1 | Hoje: descer e subir na lista com j/k | 2 | perdido (body) |
| 2 | Hoje: chegar em "Começar" e abrir | 8 | título da aula ✓ |
| 3 | Aula: nota de rodapé e volta | 18 | "Voltar à referência" |
| 4 | Aula: ampliar diagrama e fechar com Esc | 28 | "Ampliar" ✓ |
| 5 | Aula: copiar código | 8 | "Código copiado" ✓ |
| 6 | Aula: pular ao exercício pelo índice | 41 | primeira opção |
| 7 | Exercício: opção 2 e campo "Por quê?" | 4 | campo ✓ |
| 8 | Exercício: enviar com Alt+2 | 1 | perdido (body) |
| 9 | Resposta esperada (R) e "Concluir aula" | 4 | título do Hoje ✓ |
| 11 | Hoje: abrir a revisão com Enter | 1 | título da revisão ✓ |
| 12 | Revisão, cartão 1: 2, Alt+3, Enter | 3 | campo do cartão 2 ✓ |
| 13 | Revisão, cartão 2: enviar com Alt+2 | 1 | perdido (body) |
| 14 | Resumo: Enter volta ao Hoje | 1 | título do Hoje ✓ |
| 15 | Curso na lateral → Trilha → primeiro nó | 15 | nó do mapa ✓ |
| 16 | Conversa: perguntar e parar com Esc | 8 | caixa de mensagem ✓ |
| | **Total** | **143** | 3 perdas de foco |

O passo 10 (voltar ao Hoje) não custou nada: concluir a aula já leva ao Hoje. O passo 6 sozinho é 29% do total, e 23 dessas teclas vêm do item 4.

## Itens

### 1. Hoje: as linhas da sessão não entram no Tab

- **Tela:** Hoje (`today/SessionList.tsx`, linhas em `ListRow` com `onClick` num `<li>`).
- **Problema:** 0 de 3 linhas recebem foco. Só dá para escolher uma linha com j/k ou setas, atalhos que não aparecem na tela nem para o leitor de tela. Com Tab só se chega em "Começar", que sempre abre o primeiro item pendente; abrir a revisão ou outra aula exige saber dos atalhos. Depois de j/k o foco fica no `body`.
- **Print:** `mockups/146/passo-01.png`
- **Correção:** cada linha vira um link ou botão (o título já serve de nome) dentro do `<li>`, com o mesmo destino do clique. j/k e setas continuam, movendo o foco para a linha escolhida em vez de só pintá-la.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 2. Exercício e revisão: o foco cai no vazio depois de enviar

- **Telas:** Aula, exercício (`lesson/Exercise.tsx`); Revisão, último cartão (`review/ReviewCardView.tsx`, `review/ReviewSummary.tsx`).
- **Problema:** ao enviar com Alt+1..3 (ou o botão de confiança), os botões ficam desabilitados ou somem e o foco vai para o `body`. Nada é anunciado: quem usa leitor de tela não sabe que a nota chegou nem onde ela está, e o próximo Tab recomeça do topo da página. No último cartão da revisão acontece o mesmo quando o resumo aparece. No cartão 1 o foco vai para o título da revisão (melhor, mas lê a tela do começo).
- **Print:** `mockups/146/passo-08.png`, `mockups/146/passo-13.png`, `mockups/146/passo-12-conferido.png`
- **Correção:** depois de enviar, levar o foco para o resultado: a seção "Nota" do exercício e o título do resumo da revisão, com `tabIndex={-1}`. Na revisão, o cartão conferido pode focar o próprio resultado em vez do título da tela.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 3. Índice "Nesta aula" rola, mas não leva o foco

- **Tela:** Aula (`lesson/LessonAside.tsx`, `lesson/LessonOutlineLine.tsx`).
- **Problema:** Enter em "Exercício: Decidir" rola a página até o exercício, mas o foco fica no botão do índice. O próximo Tab volta ao conteúdo de cima: foram mais 23 Tabs até a primeira opção. O índice, que devia ser o atalho da aula de 46 paradas, não poupa nenhuma.
- **Print:** `mockups/146/passo-06.png`
- **Correção:** depois de rolar, focar o destino (a seção ou o título dela, com `tabIndex={-1}` e `preventScroll` para não pular duas vezes). Estimativa: o passo 6 cai de 41 para cerca de 19 teclas.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 4. Opções do exercício: três paradas de Tab e o foco não acompanha o número

- **Tela:** Aula, exercício (`lesson/Exercise.tsx:94`).
- **Problema:** o grupo tem `role="radiogroup"`, mas cada opção é uma parada de Tab e as setas não trocam a opção, ao contrário do que o leitor de tela promete para um grupo de rádio. Ao apertar "2", a opção 2 fica marcada e o foco continua na opção 1: o leitor lê "Assíncrona, não marcado" logo depois da escolha.
- **Print:** `mockups/146/passo-07.png`
- **Correção:** foco móvel no grupo: só a opção marcada (ou a primeira) fica no Tab, setas movem e marcam, e os números 1–3 também levam o foco para a opção marcada. Tira 2 Tabs por exercício.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 5. Atalhos que o leitor de tela não anuncia

- **Telas:** Hoje, Aula, Revisão, Quadro.
- **Problema:** parte dos atalhos tem `aria-keyshortcuts` (opções 1–3 do exercício, Alt+1..3 da confiança) e parte não. Sem ele, quem não vê a tecla desenhada não sabe que ela existe:

  | Tela | Tecla | O que faz | Aparece na tela | `aria-keyshortcuts` |
  | --- | --- | --- | --- | --- |
  | Hoje | j/k, ↑/↓ | escolhe a linha | — | — |
  | Hoje | Enter | abre a linha escolhida | ✓ ("Começar") | — |
  | Aula | R | abre a resposta esperada | ✓ | — |
  | Revisão | 1–3 | marca a opção do cartão | ✓ | — |
  | Revisão | Enter | próximo cartão | ✓ | — |
  | Revisão | Ctrl+. | "Não sei" | ✓ | — |
  | Revisão | Esc | sai para o Hoje | ✓ ("Sair") | — |
  | Resumo da revisão | Enter | volta ao Hoje | ✓ | — |
  | Quadro | G | guarda o link | ✓ | — |

- **Print:** `mockups/146/passo-11.png`, `mockups/146/passo-12.png`
- **Correção:** pôr `aria-keyshortcuts` no controle que cada tecla aciona (como já faz `ConfidenceButtons.tsx:24`) e esconder a tecla desenhada do leitor com `Kbd hidden`. Para j/k, um texto curto sob a lista ("j e k escolhem, Enter abre"), ou nada se o item 1 for feito.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 6. Diagrama ampliado: o Tab sai do diálogo

- **Tela:** Aula, diálogo "Diagrama" (`<dialog>` com `showModal`).
- **Problema:** ao abrir, o foco vai para "Fechar" e o Esc devolve o foco a "Ampliar" (bom). Mas o Tab alterna entre "Fechar" e o `body`, fora do diálogo. No navegador isso leva à barra do navegador; no desktop não há barra, e o foco some até o próximo Tab.
- **Print:** `mockups/146/passo-04-dialogo.png`
- **Correção:** com um só controle, prender o Tab nele (Tab e Shift+Tab ficam em "Fechar").
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 7. Nota de rodapé: a página rola, o foco fica

- **Tela:** Aula, notas de rodapé.
- **Problema:** Enter em "[1]" rola até a nota, mas o foco fica na referência; o mesmo na volta ("Voltar à referência"). O Tab seguinte já sai do lugar certo, mas o leitor de tela não lê a nota.
- **Print:** `mockups/146/passo-03.png`
- **Correção:** levar o foco para a nota (e, na volta, para a referência), como no item 3.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 8. Copiar código: só o nome do botão muda

- **Tela:** Aula e Conversa (`tutor/rich/CodeBlock.tsx:15`).
- **Problema:** a cópia funciona (conferido na área de transferência) e o botão passa a se chamar "Código copiado", mas não há aviso. Leitores de tela nem sempre leem a troca de nome do botão que já tem foco.
- **Print:** `mockups/146/passo-05.png`
- **Correção:** um `role="status"` invisível com "Código copiado", como o do orientador (`tutor/MessageList.tsx:24`).
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

## O que já funciona

- Trocar de tela leva o foco ao título (aula, revisão, Hoje, mapa); Conversa e Estudo focam a caixa de mensagem.
- "Pular para o conteúdo" é o primeiro Tab.
- O diálogo de diagrama abre com foco em "Fechar" e devolve o foco a "Ampliar" no Esc.
- O cartão de texto da revisão recebe o foco sozinho; Enter no resumo volta ao Hoje.
- Esc para a resposta do orientador, o foco fica na caixa e o aviso "Resposta interrompida." é lido.
- O anel de foco aparece nos controles visitados. Nos nós do mapa ele é um círculo desenhado; na caixa de mensagem, a borda e a sombra (a leitura automática marcou "sem anel" nos dois, conferido no estilo calculado e nos prints `passo-15-no-focado.png` e `passo-16.png`). Os títulos que recebem foco ao trocar de tela não têm anel, como esperado para foco vindo do app.
- O mapa da trilha navega por Tab, nó a nó; as setas não fazem nada, o que está de acordo com um mapa de links.

## Depois: medição de novo (card 160)

Data: 2026-12-11. Base: `origin/main` em `79542b7`, já com os cards 148 e 149. Mesmo roteiro e mesma janela (960×600, teclas pelo CDP, sem clique). Mudança na cópia fictícia do cofre: a revisão de hoje passou a ter três cartões, `c1` e `c2` de seleção seguidos e `c3` de texto, para medir o caso seleção→seleção. Por isso a revisão ganhou um passo (13), e a numeração dos passos seguintes sobe um. As voltas de Tab por tela não foram refeitas. Prints em `mockups/160/`, medidas em `mockups/160/_fluxo160.json`.

### Custo em teclas, antes e depois

Teclas de navegação; texto digitado fora da conta.

| Passo | O que | Antes (146) | Depois (160) | Foco no fim, depois |
| --- | --- | --- | --- | --- |
| 1 | Hoje: j/k na lista | 2 | 2 | linha "Replicação com líder" ✓ |
| 2 | Hoje: chegar em "Começar" e abrir | 8 | 4 | título da aula ✓ |
| 3 | Aula: nota de rodapé e volta | 18 | 18 | referência "1" ✓ |
| 4 | Aula: ampliar diagrama e fechar com Esc | 28 | 28 | "Ampliar" ✓ |
| 5 | Aula: copiar código | 8 | 8 | "Código copiado" ✓ |
| 6 | Aula: pular ao exercício pelo índice | 41 | 19 | primeira opção ✓ |
| 7 | Exercício: opção 2 e campo "Por quê?" | 4 | 2 | campo ✓ |
| 8 | Exercício: enviar com Alt+2 | 1 | 1 | seção "Nota" ✓ |
| 9 | Resposta esperada (R) e "Concluir aula" | 4 | 4 | título do Hoje ✓ |
| 11 | Hoje: abrir a revisão com Enter | 1 | 1 | título da revisão ✓ |
| 12 | Revisão, cartão 1 (seleção): 2, Alt+3, Enter | 3 | 3 | título do cartão 2 ✓ |
| 13 | Revisão, cartão 2 (seleção depois de seleção): 1, Alt+3, Enter | — | 3 | campo do cartão 3 ✓ |
| 14 | Revisão, último cartão (texto): enviar com Alt+2 | 1 | 1 | título "Revisão concluída" ✓ |
| 15 | Resumo: Enter volta ao Hoje | 1 | 1 | título do Hoje ✓ |
| 16 | Curso na lateral → Trilha → primeiro nó | 15 | 18 | nó do mapa ✓ |
| 17 | Conversa: perguntar e parar com Esc | 8 | 8 | caixa de mensagem ✓ |
| | **Total** | **143** | **121** (118 sem o passo 13, novo) | **0 perdas de foco** (antes 3) |

- **Passo 6:** caiu de 41 para 19 teclas, como estimado no item 3. O salto do índice leva o foco à seção do exercício, e 1 Tab chega na opção.
- **Passos 2 e 16:** as linhas do Hoje agora entram no Tab (item 1). Isso encurta o caminho até "Começar", porque o j/k deixa o foco na linha (8 → 4). E alonga o caminho até o curso na lateral: depois do resumo, o Tab sai do título do Hoje e passa pelas 3 linhas (9 → 12 Tabs, 15 → 18 teclas).
- **Passo 7:** o grupo de opções virou uma parada só (item 4). O "2" marca a opção e leva o foco para ela, e 1 Tab chega no campo.

### Itens do 146, depois

| Item | Situação | O que a medição mostrou |
| --- | --- | --- |
| 1. Linhas do Hoje fora do Tab | resolvido | 3 de 3 linhas no Tab; j/k move o foco para a linha (`passo-01.png`) |
| 2. Foco no vazio depois de enviar | resolvido | exercício → seção "Nota"; último cartão → "Revisão concluída"; cartão conferido → "Próximo cartão" (`passo-08.png`, `passo-14.png`, `passo-12-conferido.png`) |
| 3. Índice rola sem levar o foco | resolvido | o foco vai para a seção do exercício (`passo-06.png`) |
| 4. Opções com três paradas | resolvido | uma parada; o número leva o foco à opção marcada (`passo-07.png`) |
| 5. Atalhos sem anúncio | resolvido nos pontos medidos | `aria-keyshortcuts` em "Começar" (Enter), nas opções 1–3, em Alt+1..3 e em "Sair" (Escape) |
| 6. Tab sai do diálogo | resolvido | 6 Tabs ficam em "Fechar"; o Esc devolve o foco a "Ampliar" (`passo-04-dialogo.png`) |
| 7. Nota de rodapé sem foco | resolvido | Enter em "[1]" foca a nota; "Voltar à referência" foca o "1" (`passo-03.png`) |
| 8. Copiar código sem aviso | resolvido | a região de aviso diz "Código copiado" (`passo-05.png`) |

### Seleção→seleção na revisão

- Do cartão 1 para o cartão 2, os dois de seleção, o Enter leva o foco ao título do cartão 2.
- O cartão 2 abre sem opção marcada, e o "1" marca a opção e leva o foco a ela.
- O Alt+3 confere o cartão e leva o foco a "Próximo cartão".
- O Enter seguinte leva o foco ao campo do cartão 3, de texto.
- Nenhuma perda de foco e nenhum estado do cartão 1 sobrando (`passo-12.png`, `passo-13-conferido.png`).

### O que sobra

- Os títulos e seções que recebem foco do app ("Nota", "Revisão concluída", título das telas) não têm anel, como esperado para foco vindo do app. A caixa de mensagem e os nós do mapa mostram o foco pela borda e pelo círculo desenhado, como no 146.
- No exercício, enviar não muda a região de aviso. Quem usa leitor de tela ouve o nome da seção "Nota" ao receber o foco, mas não um aviso separado. Não é perda de foco; fica como observação.

## Caminho até a lateral (card 171)

Base: `origin/main` em `c508236`. Mesmo roteiro do 160, prints e medidas em `mockups/171/` (`_antes-fluxo171.json` e `_depois-fluxo171.json`).

A lista do Hoje virou uma parada só no Tab: só a linha escolhida (ou a primeira) tem `tabindex="0"`; as outras ficam com `-1` e continuam alcançáveis por j/k e pelas setas, que já levam o foco à linha (ganho do 148 mantido). As linhas anunciam `aria-keyshortcuts="ArrowUp ArrowDown"`.

| Passo | O que | Antes (171) | Depois (171) | Foco no fim |
| --- | --- | --- | --- | --- |
| 2 | Hoje: chegar em "Começar" e abrir | 4 | 2 | título da aula, igual |
| 16 | Curso na lateral → Trilha → primeiro nó | 18 (12 Tabs até o curso) | 16 (10 Tabs) | nó do mapa, igual |
| | **Total do roteiro** | **256** | **252** | nenhum outro passo mudou |

- Antes do 148 eram 9 Tabs até o curso. Sobra 1 Tab, que é a parada da lista: tirar essa também desfaria o item 1 do 146.
