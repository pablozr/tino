# Auditoria do desktop e do leitor de tela (card 88)

Data: 2026-12-11. Base: `origin/main` em `40aa01b`. Complementa a auditoria do front (card 77, `2026-12-10-auditoria-front.md`), que não abriu o app desktop.

## Como foi feita

- App desktop (Electron 45.6.1) aberto a partir do repositório com perfil e cofre fictícios: `electron.exe --user-data-dir=<worktree>/.cache/desktop-perfil apps/desktop --port 47941 --data-dir .cache/vault-exemplo ... --tutor fake`. O cofre é o de exemplo (`node scripts/dev-sample.ts`, dados fictícios). O Tino do Pablo, o perfil dele e a porta padrão (47821) não foram tocados.
- Janela: tamanho padrão (1280×800), tamanho mínimo, fechar, segunda instância, atalhos de teclado. Bandeja e supervisor do servidor: lidos no código (`apps/desktop/src`) e conferidos com dois cenários de porta ocupada, cada um com um perfil fictício próprio (`desktop-perfil2`, `desktop-perfil3`).
- Leitor de tela: o Narrador lê a árvore de UI Automation que o Chromium do Electron monta a partir da árvore de acessibilidade da página. Li essa árvore de duas formas: (1) a árvore UIA da janela do desktop, (2) a árvore de acessibilidade do Chromium (`Accessibility.getFullAXTree`) das telas Hoje, Conversa, Estudo, Aula, Trilha, Quadro e Revisão, servidas pelo mesmo `apps/web/dist`. O Narrador não foi ligado com áudio (afetaria a máquina inteira); os itens abaixo vêm de papéis, nomes e títulos que ele anuncia. A árvore bruta está em `mockups/88/ax-arvore.txt`.
- Prints em `C:\Users\Pablo\OpenBot\Shared\tino-time\mockups\88\` (fora do repositório). Abaixo, `mockups/88/<arquivo>`.

O que já está coberto por cards em andamento não entra como item: aula e Hoje na janela mínima (85 e 86, ver `mockups/88/03-hoje-tamanho-minimo.png` e `05-aula-tamanho-minimo.png`), "Pular para o conteúdo" (86), "Lendo" num lugar só (87), erros com "Tentar de novo" (84).

## Itens

### 1. Porta ocupada por outro programa: a janela fica em "Abrindo…" para sempre e a bandeja não avisa

- **Tela:** janela inteira e bandeja (`apps/desktop/src/server/server-supervisor.ts:86`, `apps/desktop/src/tray/tray-view.ts`).
- **Problema:** com a porta ocupada por um programa que aceita a conexão mas não responde HTTP, o servidor sai com código 3 e o supervisor chama `probe()` para ver se é outro Tino. O `fetch` de `probe()` não tem tempo limite e fica preso: o estado nunca vira `port-busy`, a dica da bandeja continua "Tino" e o item "Tentar religar o servidor" não aparece. A janela mostra "Abrindo a conversa…" e "Reconectando ao servidor" sem fim, sem dizer o motivo nem oferecer saída. É o caso "o desktop não abre" deste card. Conferido: o processo do servidor já tinha saído e o processo principal seguia com conexões abertas na porta.
- **Print:** `mockups/88/07-porta-ocupada-sem-servidor.png`
- **Correção:** `probe()` com `AbortSignal.timeout(...)` (≈2 s), com teste no `server-supervisor.test.ts` simulando um `fetch` que nunca responde. Na janela, quando o servidor não volta depois de algumas tentativas, trocar "Reconectando ao servidor" por uma mensagem com o motivo ("A porta 47821 está em uso por outro programa") e o caminho do `server.log`.
- **Esforço:** M

### 2. Porta ocupada por outro Tino: reaproveita sem avisar, mesmo com outro cofre

- **Tela:** janela inteira (`server-supervisor.ts:86`, estado `reused`).
- **Problema:** se já existe um Tino na porta, o desktop o reaproveita. O `/health` só confere `app: "tino"`, não o cofre. Abrindo o desktop com `--data-dir` diferente na porta de outro Tino, a janela mostra os dados do outro, sem nenhum aviso, e a bandeja diz só "Tino".
- **Print:** `mockups/88/06-porta-ocupada-outro-servidor.png`
- **Correção:** o `/health` devolver também o caminho do cofre (ou um hash dele) e o supervisor tratar cofre diferente como `port-busy`, caindo no aviso do item 1. Mexe no servidor além da tela: precisa de decisão do Líder.
- **Esforço:** M

### 3. Troca de tela não é anunciada e o título da janela é sempre "Tino"

- **Tela:** todas (`apps/web/src/app/App.tsx`, `apps/web/index.html`).
- **Problema:** a navegação é por hash; ao clicar em Hoje, Quadro ou numa aula, o foco fica no link clicado e `document.title` continua "Tino" em todas as rotas. O Narrador não diz que a tela mudou; quem usa Alt+Tab ou a barra de tarefas também vê só "Tino".
- **Print:** `mockups/88/ax-arvore.txt` (cada bloco mostra `document.title="Tino"`)
- **Correção:** ao trocar de rota, `document.title = "<tela> · Tino"` (ex.: "Consistência · Tino") e mover o foco para o título da tela (o `#conteudo` do card 86 ou o `h1` do item 4).
- **Esforço:** P

### 4. Quase nenhuma tela tem título de seção (h1)

- **Tela:** Hoje (estado vazio), Conversa, Estudo, Trilha, Quadro, Revisão (`apps/web/src/layout/TopBar.tsx:7`).
- **Problema:** o título da barra ("Hoje", "Quadro", "Conversa", o nome do curso) é um `<span>`. Só a Aula e o Hoje com sessão têm `h1`. Na Trilha e no Quadro há `h2` sem `h1`; na Conversa, no Estudo e na Revisão não há título nenhum. No Narrador, a tecla H (próximo título) não acha onde a tela começa.
- **Print:** `mockups/88/02-hoje-ctrl-mais-sem-zoom.png` (Hoje sem título na árvore) e `mockups/88/ax-arvore.txt`
- **Correção:** `TopBar` renderizar o título como `<h1>`, e as telas que já têm `h1` próprio (Aula, Hoje com sessão) passarem a usar `h2` ou deixarem o da barra. Mesmo visual: só a tag muda.
- **Esforço:** P

### 5. Sem zoom pelo teclado (Ctrl + / Ctrl −)

- **Tela:** janela (`apps/desktop/src/window/main-window.ts:15`).
- **Problema:** `win.removeMenu()` tira o menu e, com ele, os atalhos de zoom do Electron. Ctrl+= foi enviado à janela e nada mudou. Quem enxerga pouco não tem como aumentar o texto dentro do app.
- **Print:** `mockups/88/02-hoje-ctrl-mais-sem-zoom.png` (depois de Ctrl+=)
- **Correção:** tratar Ctrl+=, Ctrl+− e Ctrl+0 em `webContents.on("before-input-event")` com `setZoomLevel`, sem devolver a barra de menu. Teste no desktop com um `webContents` falso.
- **Esforço:** P

### 6. Nomes que o Narrador lê mal

- **Tela:** barra lateral, Quadro e Aula.
- **Problema:**
  - O link do curso é lido "3 de 5 aulas Sistemas distribuídos 3 d": o anel de progresso vem antes do nome e "3 d" não diz que são dias (`layout/SidebarCourse.tsx:16`, `layout/studies.ts:25`).
  - "Quadro 2" não diz que são 2 pendentes (`layout/Sidebar.tsx:51`).
  - Os cartões do Quadro não dizem a coluna: "Consistência acertou 0 de 1 · voltou para revisão" não diz que está em Feito, e os nomes das colunas não são títulos (`board/BoardCard.tsx:37`).
  - O campo da pergunta sobre o raciocínio, na Aula, não tem nome: o Narrador diz só "editar" (`lesson/FollowUpQuestion.tsx:23`).
- **Print:** `mockups/88/08-aula-campo-sem-nome.png`, `mockups/88/04-quadro-tamanho-minimo.png`
- **Correção:** `aria-label` no link do curso ("Sistemas distribuídos, 3 de 5 aulas, há 3 dias") com o anel `aria-hidden`; contador com texto só para leitor ("2 pendentes"); colunas do Quadro como `h3` e cada coluna como lista; `aria-labelledby` do campo apontando para a pergunta.
- **Esforço:** P

### 7. Ícone do app é o do Electron

- **Tela:** barra de título, barra de tarefas, Alt+Tab, instalador (`main-window.ts`, `apps/desktop/electron-builder.yml`).
- **Problema:** a janela não recebe `icon` e o `electron-builder.yml` não define ícone (e `signAndEditExecutable: false` impede gravar o ícone no .exe). O Tino aparece com o ícone padrão do Electron. Só a bandeja tem ícone próprio (`assets/tray.png`, 32×32, uma resolução só; em escala de 150% ele é ampliado).
- **Print:** `mockups/88/01-janela-conversa.png` (canto superior esquerdo)
- **Correção:** `icon` no `BrowserWindow` apontando para um `.ico` com 16/24/32/48/256 px, e o mesmo arquivo em `win.icon` do builder. Precisa da arte do ícone em tamanho grande: decisão do Líder sobre a fonte.
- **Esforço:** P (com a arte pronta)

### 8. Fechar some com a janela sem avisar que o Tino continua na bandeja

- **Tela:** janela e bandeja (`main-window.ts:30`, `tray/tray.ts`).
- **Problema:** o X só esconde a janela (por desenho). Não há aviso na primeira vez, nem item "Sair" fora do menu da bandeja. Quem fecha acha que saiu; o servidor segue rodando. Conferido: depois do fechar, o processo continuava vivo e abrir de novo trouxe a janela de volta (instância única funciona).
- **Print:** sem print (a janela some); comportamento conferido pela visibilidade da janela antes e depois.
- **Correção:** na primeira vez que a janela é escondida, um balão da bandeja (`tray.displayBalloon`) "O Tino continua aberto aqui. Para sair, use Sair neste ícone.", guardando que já avisou em `userData`.
- **Esforço:** P

## Ordem recomendada (até 8 cards)

1. **Porta ocupada: tempo limite no `probe()` e mensagem na janela** (item 1). M. É o único caso em que o app parece não abrir.
2. **Título da janela e anúncio da troca de tela** (item 3). P.
3. **`h1` na barra de título** (item 4). P. Junta bem com o 2: o foco vai para o `h1`.
4. **Nomes para o Narrador** (item 6). P.
5. **Zoom pelo teclado** (item 5). P.
6. **Aviso ao fechar para a bandeja** (item 8). P.
7. **Ícone do app** (item 7). P, depois da arte decidida.
8. **Outro Tino na porta com outro cofre** (item 2). M, depois de decidir se o `/health` pode dizer o cofre.

## O que ficou de fora

- **Atalhos globais:** não existe nenhum (`globalShortcut` não aparece em `apps/desktop`). Criar um (ex.: abrir o Tino de qualquer lugar) é recurso novo e precisa de decisão, não correção.
- **Narrador com áudio:** não liguei. A conferência foi pela árvore que ele lê. Vale uma passada humana curta com Ctrl+Win+Enter nas telas Conversa (resposta chegando aos pedaços no `aria-live="polite"` de `tutor/MessageList.tsx`) e Aula, que não dá para julgar só pela árvore.
- **Resposta do orientador em streaming:** não testada; precisaria de uma conversa com o tutor falso rodando dentro do desktop.
- **Janela abrindo minimizada:** nas duas vezes que abri o desktop por script (`Start-Process`) a janela nasceu minimizada. Pode ser só o jeito de abrir; não reproduzi com clique no atalho do instalador.
- **`--hidden` e o caso de falta do `apps/web/dist`:** lidos no código (`main.ts:48-51`), não exercitados.
- **Bandeja com Narrador:** o nome lido é a dica ("Tino" ou "Tino · servidor parado") e o menu é nativo do Windows; não vi problema, mas não ouvi.
