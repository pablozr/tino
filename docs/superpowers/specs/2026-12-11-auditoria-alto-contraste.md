# Auditoria de alto contraste do Windows (forced-colors) nos temas escuro e claro (card 142)

Data: 2026-12-11. Base: `origin/main` em `86e8abd`. Mesmo método das auditorias 77 (`2026-12-10-auditoria-front.md`) e 135 (`2026-12-11-auditoria-zoom.md`).

## Como foi feita

- App web servido por `packages/server` com o cofre de exemplo (dados fictícios) e `--tutor fake`, numa porta própria. O Tino do Pablo, o perfil dele e o desktop não foram abertos.
- Janela mínima do desktop, 960×600, no Chrome sem janela (CDP). O alto contraste do Windows foi emulado com `Emulation.setEmulatedMedia` e `forced-colors: active`, em dois temas:
  - **escuro:** `prefers-color-scheme: dark`. O Chrome pinta fundo preto, texto branco, links amarelos e borda de botão verde.
  - **claro:** `prefers-color-scheme: light`. Fundo branco, texto preto, links azuis.
- Nos dois temas o navegador força as cores de texto, fundo, borda e contorno e tira `box-shadow`. **Não** força `fill` e `stroke` de SVG com cor própria (`var(--…)`) nem imagens; só o que usa `currentColor` segue o tema.
- Telas: Hoje (com sessão fictícia), Quadro, Conversa, Estudo, Trilha (mapa), Aula (diagramas, tabela, código, ilustração, passos) e Revisão (escolher a opção e corrigir).
- Em cada tela e tema: botões e campos sem borda, estados (`aria-current`, `aria-pressed`, `aria-checked`, linha selecionada) que só mudam o fundo, uma volta de Tab conferindo se o foco aparece, e contraste dos SVG com cor própria contra o fundo.
- Prints em `C:\Users\Pablo\OpenBot\Shared\tino-time\mockups\142\` (fora do repositório). Abaixo, `mockups/142/<arquivo>`. Nome: `<tela>-<tema>-<n>-<ponto>.png`; `-foco-` = foco sem contorno; `aula-<tema>-bloco-<bloco>.png` = um bloco da aula. Medidas em `_142.json` e `_fig142.json`.

Não há nenhuma regra `@media (forced-colors: active)` em `apps/web` hoje. O app é só escuro (`color-scheme: dark` em `ui/global.css:46`).

## Itens

### 1. Botões sem borda viram texto solto

- **Tela:** todas. `ui/Button.module.css:7` (`border: 0` em `.button`, vale para `primary` e `ghost`), `board/BoardScreen.module.css:17` (`.option`), `tutor/rich/rich.module.css:31` (`.act`), `tutor/MessageList.module.css:78` (`.metaButton`), `tutor/Composer.module.css:55` (`.send`), `lesson/LessonAside.module.css:74` (`.lineItem`).
- **Problema:** o botão se mostra só pelo fundo (laranja no primário, nada no fantasma). Com cores forçadas o fundo vira o da página e o botão parece texto: "Começar Enter" (Hoje), "Guardar link G" e "Assunto / Sem faixas" (Quadro), "Sair Esc" (Revisão), "Ampliar" e "Copiar" (blocos da Aula e da Conversa), "Copiar" das mensagens, o botão de enviar (Conversa) e a linha "Nesta aula" (Aula). Os botões com `.outline` já mostram borda.
- **Print:** `mockups/142/hoje-claro-1-topo.png` ("Começar"), `mockups/142/quadro-escuro-1-topo.png`, `mockups/142/aula-claro-bloco-comparac-a-o.png` ("Ampliar", "Copiar")
- **Correção:** trocar `border: 0` por `border: 1px solid transparent` nessas classes. Sem cores forçadas nada muda (borda invisível; descontar 1 px do `padding` se o tamanho tiver que ficar igual). Com cores forçadas o navegador pinta a borda transparente com a cor de borda do tema. Para `.lineItem`, que é um link de texto, basta sublinhar no modo forçado.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 2. Item atual, opção ligada e linha escolhida somem

- **Tela:** barra lateral (`layout/Sidebar.module.css:97` e `:147`), Aula "Nesta aula" (`lesson/LessonAside.module.css:43`), Quadro "Assunto / Sem faixas" (`board/BoardScreen.module.css:25`), Hoje linha da sessão (`ui/ListRow.module.css:15`, `.selected`).
- **Problema:** esses estados mudam só o fundo e a cor do texto, e as duas coisas são forçadas. Em alto contraste não dá para saber em que tela se está (Hoje e Conversa ficam iguais aos outros itens), qual modo do Quadro está ligado, nem qual linha de Hoje está escolhida com j/k. Este último pesa mais: Enter abre a linha escolhida, e ela não aparece.
- **Print:** `mockups/142/hoje-claro-1-topo.png` (Hoje na lateral e a primeira linha estão escolhidos), `mockups/142/quadro-escuro-1-topo.png`, `mockups/142/conversa-escuro-1-topo.png`
- **Correção:** um bloco `@media (forced-colors: active)` com `background: Highlight; color: HighlightText` (ou `outline: 2px solid Highlight`) em `[aria-current]`, `[aria-pressed="true"]` e `.selected`. Fora do modo forçado nada muda.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 3. Conversa: caixa de mensagem sem foco visível

- **Tela:** Conversa e Estudo (`tutor/Composer.module.css:14` e `:36`).
- **Problema:** o campo tira o contorno (`outline: none`) e o foco aparece só como borda laranja no `.composer:focus-within`. A cor da borda é forçada para a mesma do repouso, então com o foco ali só se vê o cursor piscando. Foi o único foco invisível na volta de Tab (WCAG 2.4.7).
- **Print:** `mockups/142/conversa-escuro-foco-1.png`, `mockups/142/conversa-claro-foco-1.png`
- **Correção:** em `.composer:focus-within`, somar `outline: 2px solid var(--accent); outline-offset: -1px` (ou só no modo forçado, `outline: 2px solid Highlight`). O contorno não some com cores forçadas, ao contrário da troca de cor da borda.
- **Esforço:** P
- **Prompt/agente:** não mexe. Só `apps/web`.

### 4. Ícones com cor própria somem no tema claro (e alguns no escuro)

- **Tela:** Hoje (ícones de progresso das linhas), barra lateral (anel de progresso do curso), Estudo (ícones e bolinhas das aulas), Aula (ícones dos destaques), Revisão (chip e ponto da opção escolhida).
- **Problema:** SVG com `fill`/`stroke` em `var(--accent)`, `var(--ok)` etc. não é forçado e fica com a cor do tema escuro do Tino. No claro o laranja `rgb(212,137,90)` dá 2,79:1 contra o branco e o laranja claro `rgb(224,164,124)` dá 2,15:1, abaixo dos 3:1 da WCAG 1.4.11. No escuro, o trilho do anel do curso (`rgb(42,36,32)`) dá 1,37:1 e as bolinhas das aulas no Estudo (`rgb(58,49,42)`) dão 1,65:1. Os ícones que usam `currentColor` seguem o tema e estão bem.
- **Print:** `mockups/142/hoje-claro-1-topo.png` (ícone da primeira linha e anel do curso), `mockups/142/estudo-claro-1-topo.png`, `mockups/142/revisao-claro-4-escolhida.png`
- **Correção:** um bloco `@media (forced-colors: active)` em `ui/global.css` que troca os tokens de cor por cores do sistema (ex.: `--accent`, `--ok`, `--partial` → `CanvasText` ou `Highlight`; `--border`, `--border-strong` → `GrayText`; `--bg`, `--canvas`, `--surface-2` → `Canvas`; `--text*` → `CanvasText`). Como os SVG leem os tokens, eles passam a seguir o tema sem mexer em cada componente. Conferir tela por tela depois, porque o mesmo token também pinta coisas que o navegador já força.
- **Esforço:** M
- **Prompt/agente:** não mexe. Só `apps/web`.

### 5. Trilha: o mapa fica escuro dentro do tema claro

- **Tela:** Trilha (`trail/TrailMap.tsx:10-96`, `trail/TrailMap.module.css:15`).
- **Problema:** o mapa é todo SVG com tokens. No claro, os cartões das unidades continuam marrom-escuros sobre o branco, os nomes ganham um halo escuro (`stroke: var(--bg)`) e o texto cinza `rgb(201,192,180)` dá 1,8:1; o âmbar "revisar" dá 2,16:1. No escuro o mapa é legível. Os estados não dependem só da cor: cada nó tem ícone (visto, setas, cadeado) e texto ("· revisar", "trancado"). O anel de foco (laranja, cor própria) aparece nos dois temas.
- **Print:** `mockups/142/mapa-claro-1-topo.png`, `mockups/142/mapa-claro-2-meio.png`, `mockups/142/mapa-escuro-1-topo.png`
- **Correção:** sai quase toda com o item 4 (o halo usa `--bg`, os cartões usam `--active`/`--surface-2`). Depois dele, conferir o mapa nos dois temas e, se ainda sobrar, um ajuste local no modo forçado (ex.: halo `Canvas`, texto `CanvasText`, linhas `GrayText`).
- **Esforço:** M (depois do item 4)
- **Prompt/agente:** não mexe. Só `apps/web`.

### 6. Aula: diagramas não seguem o alto contraste

- **Tela:** Aula e Estudo, blocos de diagrama, linha do tempo, ilustração e passos (`tutor/rich/SvgBlock.tsx:7`).
- **Problema:** o diagrama vira `<img>` com o SVG num `data:` URL. Imagem nunca é forçada. No tema claro as caixas continuam marrom-escuras com texto claro (legível dentro da caixa), mas as setas cinza-amarronzadas ficam fracas no branco e os rótulos das setas ganham uma tarja cinza. No escuro as bordas das caixas mal aparecem. O texto do `alt` é só "Diagrama", então quem não enxerga o desenho não tem a informação por outro caminho.
- **Print:** `mockups/142/aula-claro-bloco-como-a-escrita-anda.png`, `mockups/142/aula-escuro-bloco-como-a-escrita-anda.png`, `mockups/142/aula-claro-bloco-linha-do-tempo-de-uma-fa.png`, `mockups/142/aula-claro-bloco-passos-do-failover.png`
- **Correção:** a investigar, e passa por decisão:
  - colocar o SVG inline e sanitizado, para o navegador forçar as cores (mexe em segurança do conteúdo; pede ADR);
  - ou gerar o SVG com cores que funcionem nos dois fundos e um `alt` que descreva o diagrama (mexe em quem gera o diagrama, talvez em prompt).
  Até lá, um paliativo: no modo forçado, fundo fixo atrás da imagem (`forced-color-adjust: none; background: #fff` ou do tema escuro do Tino), para o desenho ficar sempre no fundo em que foi pensado.
- **Esforço:** G
- **Prompt/agente:** pode mexer (descrição do diagrama no `alt`). Precisa de decisão antes.

## Ordem recomendada

1. **Linha escolhida e item atual** (item 2). P. Enter age numa linha que não aparece; é o que mais atrapalha.
2. **Foco da caixa de mensagem** (item 3). P. Único foco invisível.
3. **Botões com borda** (item 1). P.
4. **Tokens de cor no modo forçado** (item 4). M. Conserta os ícones e prepara o mapa.
5. **Mapa no tema claro** (item 5). M. Conferir depois do item 4.
6. **Diagramas da aula** (item 6). G. Pede decisão.

Os itens 1, 2 e 3 cabem num PR só de CSS (bom para o card 143). Sem cores forçadas o visual não muda; dá para provar com prints antes/depois iguais no modo normal e diferentes no modo forçado.

## Já coberto

- **Foco pelo Tab:** em todas as telas, menos a caixa de mensagem (item 3), o contorno aparece nos dois temas. Nos nós do mapa o foco é um anel SVG laranja, visível nos dois temas.
- **Links:** sublinhados e na cor de link do tema. Os cartões do Quadro são links e ganham borda de link.
- **Blocos de código:** com borda e legíveis; as cores da sintaxe viram texto comum. Código no meio do texto também tem borda.
- **Tabela da aula:** linhas e cabeçalho visíveis nos dois temas (`mockups/142/aula-claro-bloco-comparac-a-o.png`).
- **Revisão:** a opção escolhida troca o ícone (círculo vazio para círculo com ponto), não só a cor. No código (`review/ReviewCardView.tsx`), certa e errada aparecem também como texto ("Sua escolha · certa", "Certa") e com ícone.
- **Estados do mapa:** ícone e texto em cada nó, não só cor (ver item 5 para o contraste).
- **Logo:** decorativo; o nome "Tino" está ao lado em texto.
- **`input` sem borda na Aula:** é a caixa de seleção nativa da lista de tarefas ("Alarme de atraso"), desenhada pelo sistema. Falso positivo.

## O que ficou de fora

- **Revisão corrigida:** com `--tutor fake` a resposta falha ("Não foi possível enviar a resposta"), então os prints de certa/errada não saíram. Conferi só pelo código (ver "Já coberto").
- **Temas reais do Windows** (Aquático, Deserto, Crepúsculo, Céu noturno): só a emulação do Chrome com a paleta padrão. As cores mudam, as regras não. O desktop (Electron) não foi aberto em alto contraste.
- **Leitor de tela:** não ouvi; só olhei o `alt` dos diagramas (item 6).
- **Modo forçado com zoom 200%:** não combinei com a auditoria 135.
