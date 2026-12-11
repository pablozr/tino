# Diagramas da aula em alto contraste: opções seguras (card 145)

Data: 2026-12-11. Base: `origin/main` em `ab1db18`. Continua o item 6 da auditoria 142 (`2026-12-11-auditoria-alto-contraste.md`).

## Resumo

Recomendação: **opção C** para o mermaid. No alto contraste, a tela lê a paleta real do Windows (`Canvas`, `CanvasText`) numa página comum e desenha o mermaid com essas cores em hex. O diagrama continua `<img>` com SVG em data URI, então a superfície de XSS não muda, não entra dependência nova e o nome do card 132 fica igual. O SVG livre (bloco ```svg) fica como está por enquanto. Ele já pede fundo escuro próprio, então continua legível, só não segue a paleta.

Não recomendado: SVG inline (opção A). Precisa de um sanitizador que o projeto não tem. Também deixa o `<style>` do modelo valer para o app inteiro no desktop, onde a CSP aceita `style` inline.

## Como foi feito

- Prova descartável, fora do repositório: uma página com nove casos de SVG (`poc-*.png`), o mermaid 12.4.1 do projeto numa página solta (`mermaid-*.png`) e um remendo local no `MermaidBlock.tsx` que **não** está neste PR (`depois-*.png`). O remendo foi desfeito e o `antes-*` saiu do código da main.
- App servido por `packages/server` com o cofre de exemplo (dados fictícios) e `--tutor fake`. Aula "04 · Replicação com líder", que tem dois fluxogramas, uma sequência e uma ilustração em SVG livre.
- Chrome sem janela (CDP), 960×600. Alto contraste emulado com `forced-colors: active` em dois temas, como no 142: **escuro** (fundo preto) e **claro** (fundo branco).
- Prints em `C:\Users\Pablo\OpenBot\Shared\tino-time\mockups\145\` (fora do repositório). Medidas em `_poc-145.json`, `_mermaid-145.json`, `_antes-145.json` e `_depois-145.json`.

## O que existe hoje

- `tutor/rich/MermaidBlock.tsx`: o mermaid roda com `securityLevel: "strict"`, `htmlLabels: false` e cores fixas em hex (`#2A1B14`, `#EDE7DF`, `#D4895A`…). O SVG vira `<img>` por `SvgImage`.
- `tutor/rich/SvgBlock.tsx`: o bloco ```svg vem do modelo. `svgSourceSchema` (`packages/core/src/conversation/rich-block.schema.ts`) só confere o começo `<svg`, o fim `</svg>` e o tamanho (100 000). **Não há sanitização.** Hoje isso é seguro porque SVG dentro de `<img>` não roda script, não carrega nada de fora e não alcança a página.
- O botão "Ampliar" (`RichCard.tsx`) mostra o mesmo `<img>` num `<dialog>`. O que valer para o card vale para o ampliado.
- Nome no leitor de tela (card 132, `diagram-label.ts`): o `alt` do `<img>` é "Diagrama: <título>" ou "Ilustração: <título>". O título vem de `accTitle`/`title` do mermaid ou do `aria-label`/`<title>` do SVG.
- CSP do servidor (`packages/server/src/http/static.ts`): `default-src 'self'`, `style-src 'self'`, `img-src 'self' data:`. Não há `script-src` próprio, então valem as regras de `default-src`. CSP do desktop (`apps/desktop/src/window/app-files.ts`): `script-src 'self'`, mas `style-src 'self' 'unsafe-inline'`.
- Sanitizador: nenhum direto. O `dompurify` 3.5.0 só está instalado porque o `mermaid` depende dele, e o mermaid usa ele só nos rótulos.

## O que a prova mostrou

Print: `mockups/145/poc-escuro.png` e `mockups/145/poc-claro.png`.

| Caso | Escuro | Claro |
|---|---|---|
| A. `<img>`, cores fixas (hoje) | cores próprias | cores próprias |
| B. `<img>` com `@media (forced-colors)` no `<style>` do SVG | **ignora** | **ignora** |
| C. `<img>` com `Canvas`/`CanvasText` no SVG | caixa **branca** (cor padrão, não a do usuário) | certo por acaso |
| D. `<img>` com `currentColor` | **some** (preto no preto) | certo por acaso |
| E. `<img>` com `prefers-color-scheme` (controle) | segue | segue |
| F. inline, cores fixas | cores próprias | cores próprias |
| G. inline, `Canvas`/`CanvasText` | certo | certo |
| H. inline, `currentColor` | certo | certo |
| I. `<img>` transparente sobre fundo `Canvas` | legível | texto claro **some** no branco |

- O documento do SVG dentro de `<img>` não fica sabendo do modo forçado e resolve as cores do sistema com os valores padrão. `prefers-color-scheme` chega até ele (E), mas isso não diz se o alto contraste está ligado nem quais cores o usuário escolheu.
- Na página comum, `getComputedStyle` de um elemento com `color: CanvasText` devolve a cor real do tema. Escuro: `#000000`/`#ffffff`. Claro: `#ffffff`/`#000000`.
- O mermaid recusa nomes de cor do sistema: `Error: Unsupported color format: "Canvas"`. Ele calcula tons a partir das cores do tema, então só aceita cores concretas.

**Ressalva:** tudo isso é emulação do Chrome por CDP. No alto contraste de verdade do Windows, o Chromium pode tratar o SVG em `<img>` de outro jeito. A opção C não depende disso, porque lê a paleta na página comum. Ainda assim, vale uma conferência manual num Windows com alto contraste ligado antes de fechar o item.

## Opções

### A. SVG inline com sanitização

- **Sanitização existente:** nenhuma. Teria que cobrir `<script>`, `on*=`, `<foreignObject>`, `href`/`xlink:href` com `javascript:` ou endereço externo (`<a>`, `<use>`, `<image>`), `<style>` e `style=`, `<animate>`/`<set>` mudando `href`, e `id` repetido (um `<use href="#…">` poderia copiar ícones do próprio app).
- **Risco de XSS:** alto. O conteúdo vem do modelo, e uma injeção de prompt numa fonte pode trazer SVG malicioso. A CSP segura script inline, mas:
  - Não segura um `<a href="https://…">` disfarçado de botão.
  - No desktop, `style 'unsafe-inline'` deixa o `<style>` do SVG mudar a tela inteira: esconder botões, sobrepor texto falso.
  - No servidor, `style-src 'self'` derruba o `<style>` que o próprio mermaid gera. Seria preciso reescrever o estilo do mermaid em classes.
- **Esforço:** G. Sanitizador e testes de ataque, estilo do mermaid sem `<style>`, `id` únicos por diagrama, e conferir o tamanho e o "Ampliar".
- **Dependência nova:** sim, se o sanitizador for o DOMPurify como dependência direta (sensível, precisa de decisão). Escrever uma lista de tags permitidas à mão evita a dependência, mas é a parte mais fácil de errar.
- **Nome do card 132:** dá para manter com `role="img"` e `aria-label` no `<svg>`. Precisa de teste, porque o texto de dentro não pode ser lido duas vezes.
- **Resultado no alto contraste:** bom, mas só para o que usar cor do sistema ou `currentColor` (casos G e H). Cor fixa inline continua sem mudar (caso F). Então o SVG livre do modelo também precisaria trocar as cores.

### B. Mermaid com cores do sistema ou `currentColor`, ainda em `<img>`

- **Risco de XSS:** nenhum novo.
- **Funciona?** **Não.** O mermaid recusa `Canvas`. Mesmo trocando as cores no texto do SVG depois de pronto, dentro de `<img>` `CanvasText` vira o preto padrão e `currentColor` vira preto (casos C e D): no tema escuro o diagrama some ou fica uma caixa branca.
- **Esforço:** P, mas sem resultado.
- **Dependência nova:** não.
- **Nome:** mantém.

### C. Variante forçada: paleta lida da página, desenho em hex (recomendada)

- **Como:** quando `matchMedia("(forced-colors: active)")` está ligado, ler `Canvas` e `CanvasText` (e `GrayText` para moldura de grupo, se fizer falta) com `getComputedStyle` e passar essas cores como `themeVariables` do mermaid. Fora do modo forçado nada muda. Ouvir a troca de modo para redesenhar quando o usuário ligar o alto contraste com o app aberto.
- **Prova:** `mockups/145/antes-escuro-diagrama-1.png` → `mockups/145/depois-escuro-diagrama-1.png`, idem `-2` (sequência) e `-4`, nos dois temas. Depois, o SVG tem só as cores do tema do usuário (`_depois-145.json`). Na sequência sobram três cinzas padrão do mermaid (`#eaeaea`, `#666`, `#999`) que não aparecem nos prints. Dá para fixar mais variáveis se aparecerem.
- **Risco de XSS:** nenhum novo. Continua `<img>`, o texto do modelo passa pelo mesmo `mermaid.render` com `securityLevel: "strict"`, e as cores vêm do navegador, não do modelo.
- **Esforço:** P a M. Cerca de 40 linhas em `MermaidBlock.tsx`: chamar `mermaid.initialize` com o tema certo antes de cada desenho, porque a configuração é global, e redesenhar na troca de modo. Mais um teste da função que monta as variáveis a partir da paleta (função pura, testável sem DOM).
- **Dependência nova:** não.
- **Nome do card 132:** mantém, o `alt` não muda (`_depois-145.json`).
- **Limite:** só o mermaid. O SVG livre não passa pelo tema.

### D. Outras

- **D1. SVG livre recolorido no texto (não testado):** no modo forçado, trocar cada `fill`/`stroke` em hex do SVG livre pela cor de fundo ou de texto do usuário, conforme for escuro ou claro, e manter `<img>`. Não muda o risco de XSS, porque a saída continua em `<img>`. Esforço M e frágil: `<style>` interno, `rgb()`, nomes de cor e degradês escapam. Fica para um card próprio se o SVG livre pesar.
- **D2. Deixar o SVG livre como está:** hoje ele já se vira, porque o prompt (`packages/agent/src/prompts/*.system.md`) pede "fundo escuro, texto claro". Os nós têm fundo próprio e ficam legíveis nos dois temas (`mockups/145/antes-claro-diagrama-3.png`). O ponto fraco são as linhas `#9A8E81` sobre branco, com contraste perto de 3:1. Custo zero.
- **D3. Fundo fixo atrás da imagem:** não serve. Com fundo `Canvas` claro, o texto claro do SVG some (caso I).

## Comparação

| Opção | Risco de XSS novo | Esforço | Dependência nova | Nome (card 132) | Alto contraste de verdade |
|---|---|---|---|---|---|
| A. Inline + sanitizador | alto | G | provável (DOMPurify) | mantém com trabalho | só com cores do sistema |
| B. Cores do sistema em `<img>` | nenhum | P | não | mantém | **não funciona** |
| C. Paleta lida + hex (mermaid) | nenhum | P–M | não | mantém | sim, no mermaid |
| D1. Recolorir SVG livre | nenhum | M | não | mantém | parcial |
| D2. SVG livre como está | nenhum | — | não | mantém | não, mas legível |

## Próximo passo sugerido

1. Card de produto com a opção C no `MermaidBlock`, prints antes/depois nos dois temas e o teste da função de variáveis.
2. SVG livre: D2 agora. D1 só se aparecer SVG ilegível em alto contraste.
3. Uma conferência manual com o alto contraste de verdade do Windows quando a opção C estiver pronta (ver a ressalva acima).
