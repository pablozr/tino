# Auditoria do front (card 77)

Data: 2026-12-10. Base: `origin/main` em `40aa01b`.

## Como foi feita

- App rodando local com o vault de exemplo (`node scripts/dev-sample.ts`, fixture `steady-learner`, dados fictícios), servidor com `--tutor fake` e `apps/web/dist` numa porta própria. Nenhum dado real usado.
- Capturas num Chrome headless em dois tamanhos: 1280×800 (janela padrão do desktop) e 960×600 (tamanho mínimo da janela do desktop, `minWidth`/`minHeight` em `apps/desktop/src/window/main-window.ts`). Carregamento e erro simulados segurando ou derrubando a chamada da API no navegador, sem mexer no servidor.
- Contraste calculado pela fórmula da WCAG 2.2 sobre os tokens de `apps/web/src/ui/tokens.css`.
- O app desktop (Electron) não foi aberto: ele usa trava de instância única e poderia esbarrar no Tino do Pablo. A tela do desktop é o mesmo `apps/web`; a janela estreita foi testada no tamanho mínimo dele.
- Prints em `C:\Users\Pablo\OpenBot\Shared\tino-time\mockups\77\` (fora do repositório). Abaixo, `mockups/77/<arquivo>`.

Nenhum item mexe em prompt, modelo, agente, servidor, evals ou formato do vault: todos ficam em `apps/web/src`.

## Itens

### 1. Hoje: estado vazio diz que não há aulas quando há

- **Tela:** Hoje (`today/TodayScreen.tsx`).
- **Problema:** com o curso em 3 de 5 aulas e nada pendente na sessão, a tela diz "Nenhuma aula escrita ainda. Diga ao orientador o que quer estudar.", e o painel ao lado mostra "Aulas 3 de 5". As duas frases se contradizem.
- **Print:** `mockups/77/01-hoje-vazio-texto.png`
- **Correção:** quando `andamento.course` existe, trocar o texto por algo como "Nada pendente hoje. Peça a próxima aula ao orientador."; manter o texto atual só quando não há curso.
- **Esforço:** P

### 2. Hoje: "1 sessões"

- **Tela:** Hoje, painel Andamento (`today/ProgressAside.tsx:42`).
- **Problema:** o contador usa `{sessions14} sessões` fixo; com uma sessão aparece "1 sessões".
- **Print:** `mockups/77/02-hoje-plural.png` (resposta da API ajustada para 1 sessão no navegador)
- **Correção:** singular quando o número é 1 ("1 sessão"), com teste no `ProgressAside.test.tsx`.
- **Esforço:** P

### 3. Hoje: sem estado de carregamento

- **Tela:** Hoje.
- **Problema:** enquanto `/api/today` não responde, o painel fica vazio, sem texto. As outras telas mostram "Abrindo…" (aula, quadro, trilha, estudo, conversa).
- **Print:** `mockups/77/03-hoje-carregando.png`
- **Correção:** mostrar "Abrindo o dia…" no mesmo estilo de `LessonScreen` enquanto `today.data` é `undefined` e não há erro.
- **Esforço:** P

### 4. Revisão: tela em branco ao carregar ou falhar, e sem barra de título

- **Tela:** Revisão (`review/ReviewScreen.tsx:21`).
- **Problema:** `if (today.data === undefined) return null` deixa o painel vazio no carregamento e para sempre se a API falhar. No caso "fora da sessão" aparece só uma frase, sem a barra de título que todas as outras telas têm.
- **Print:** `mockups/77/04-revisao-erro.png`, `mockups/77/04b-revisao-fora-da-sessao.png`
- **Correção:** barra com "Hoje › Revisão" em todos os estados, "Abrindo a revisão…" no carregamento e "Não foi possível abrir a revisão." com link para o Hoje no erro.
- **Esforço:** P

### 5. Erros sem ação para sair deles

- **Telas:** Aula, Hoje, Estudo, Conversa, Quadro, Trilha.
- **Problema:** todo erro é só uma frase cinza ("Não foi possível abrir esta aula."), sem "Tentar de novo" nem caminho de volta. Uma aula inexistente e uma falha de rede mostram o mesmo texto.
- **Print:** `mockups/77/05-aula-erro-sem-acao.png`, `mockups/77/05b-hoje-erro-sem-acao.png`, `mockups/77/05c-estudo-erro.png`
- **Correção:** um componente `ErrorState` em `ui/` com a frase, botão "Tentar de novo" (chama `refetch` da query) e link "Voltar ao Hoje"; usar nas seis telas.
- **Esforço:** M

### 6. Trilha inexistente mostra o id cru e um "Voltar" que não leva a lugar útil

- **Tela:** Trilha (`trail/TrailScreen.tsx:33`).
- **Problema:** com um curso que não existe, a barra mostra o id (`curso-inexistente`) como título e oferece "Voltar ao estudo", que abre outro "não encontrado". A frase vem centralizada e em negrito, diferente das outras telas.
- **Print:** `mockups/77/06-trilha-inexistente.png`
- **Correção:** título "Trilha" quando não há dados, esconder "Voltar ao estudo" nesse caso e usar o mesmo estilo de mensagem das outras telas (ou o `ErrorState` do item 5).
- **Esforço:** P

### 7. Aula apertada na janela mínima do desktop

- **Tela:** Aula (`lesson/LessonScreen.module.css`, `LessonAside`).
- **Problema:** em 960×600 a barra lateral (220 px) e o "Nesta aula" (cerca de 220 px) ficam fixos, e o texto da aula cai para uns 395 px de largura, com quatro ou cinco palavras por linha. O app não tem nenhum `@media` nem container query.
- **Print:** `mockups/77/07-aula-janela-estreita.png` (comparar com `07b-aula-janela-larga.png`)
- **Correção:** abaixo de uns 1100 px de largura, esconder o "Nesta aula" lateral e mostrar o sumário como linha compacta acima do título, deixando o texto com a largura toda.
- **Esforço:** M

### 8. Hoje em janela estreita: painel Andamento cai para baixo esticado

- **Tela:** Hoje (`today/TodayScreen.module.css`, `ProgressAside.module.css`).
- **Problema:** em 960×600 o `flex-wrap` joga o Andamento para baixo da sessão, com um vão grande no meio, e os quadradinhos dos 14 dias esticam até a largura toda.
- **Print:** `mockups/77/08-hoje-janela-estreita.png`
- **Correção:** quando o Andamento quebrar a linha, limitar a largura dele (por exemplo 320 px, alinhado à esquerda) e tirar o espaço vazio acima.
- **Esforço:** P

### 9. Foco do teclado quase invisível no mapa da trilha

- **Tela:** Trilha (`trail/TrailMap.module.css:22`).
- **Problema:** os nós têm `outline: none` e o foco só aplica `brightness(1.12)`. No print, o foco está em "Idempotência · revisar" e é difícil dizer qual nó está selecionado.
- **Print:** `mockups/77/09-trilha-foco.png`
- **Correção:** no `:focus-visible`, desenhar um anel em volta da face do nó (traço `--accent`, 2 px, afastado 4 px), além do brilho.
- **Esforço:** P

### 10. Token `--focus-ring` abaixo do contraste mínimo

- **Telas:** Conversa e Estudo (borda do campo de mensagem), Trilha (links do bloco de erros).
- **Problema:** `--focus-ring` (`#6B4430`) tem 2,3:1 sobre `--surface`; a WCAG pede 3:1 para indicador de foco. A borda do campo focado quase some. O foco global (`:focus-visible` em `global.css`) já usa `--accent`, com 6,8:1.
- **Print:** `mockups/77/10-focus-ring-composer.png`
- **Correção:** usar `--accent` nesses dois indicadores (`Composer.module.css:15`, `MistakesBlock.module.css:75`), como o foco global. Sem mudar o valor do token.
- **Esforço:** P

### 11. Texto pequeno em `--icon-tertiary` abaixo de 4,5:1

- **Telas:** barra lateral ("4 d", "Mais N estudos", "Arquivados"), dicas abaixo do campo de mensagem, meta do exercício, janelas dos blocos da trilha.
- **Problema:** `--icon-tertiary` (`#85796D`) dá 4,48:1 sobre `--surface` e 4,13:1 sobre `--active` (item selecionado), em textos de 11,5 a 12 px. Fica abaixo do AA (4,5:1) para texto normal.
- **Print:** `mockups/77/01-hoje-vazio-texto.png` ("4 d" ao lado do curso na barra lateral)
- **Correção:** trocar para `--text-secondary` (5,9:1) nos usos como texto e deixar `--icon-tertiary` só para ícones, marcadores e bordas, como o nome do token diz.
- **Esforço:** P

### 12. Sem atalho para pular a barra lateral

- **Telas:** todas (`app/App.tsx`).
- **Problema:** pelo teclado, o Tab passa por Conversa, Hoje, Quadro e cada estudo da barra lateral antes de chegar ao conteúdo. No print, o 4º Tab ainda está na barra lateral.
- **Print:** `mockups/77/12-ordem-de-foco.png`
- **Correção:** um link "Pular para o conteúdo" escondido até receber foco, como primeiro item da página, apontando para o `<main>`.
- **Esforço:** P

### 13. "Lendo perfil · plano · hoje" muda de lugar entre Conversa e Estudo

- **Telas:** Conversa (na barra de título) e Estudo (dentro do campo de mensagem).
- **Problema:** o mesmo indicador aparece em dois lugares diferentes conforme a tela, e no Estudo ele toma espaço do campo de mensagem.
- **Print:** `mockups/77/10-focus-ring-composer.png` (Conversa), `mockups/77/13-lendo-no-composer.png` (Estudo)
- **Correção:** escolher um lugar só (sugestão: a barra de título, como na Conversa) e usar nas duas telas.
- **Esforço:** P

## Ordem recomendada (até 8 cards)

1. **Hoje: textos do estado vazio e plural** (itens 1 e 2). P. Corrige o que o aluno lê toda manhã.
2. **Carregamento e erro em Hoje e Revisão** (itens 3 e 4). P. Acaba com as duas telas em branco.
3. **Foco visível: trilha e `--focus-ring`** (itens 9 e 10). P.
4. **Contraste do texto pequeno** (item 11). P. Só troca de token nos CSS.
5. **`ErrorState` com "Tentar de novo" e trilha inexistente** (itens 5 e 6). M.
6. **Aula na janela estreita** (item 7). M.
7. **Hoje na janela estreita e "Pular para o conteúdo"** (itens 8 e 12). P.
8. **"Lendo" num lugar só** (item 13). P.

## O que ficou de fora

- O app desktop (Electron) não foi aberto, pelo motivo acima. Bandeja e atalhos globais não entraram.
- Fluxos que dependem do orientador real (respostas em stream, correção pelo modelo) só foram vistos com `--tutor fake`.
- Leitor de tela não foi testado; só foco do teclado e contraste.
