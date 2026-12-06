# Avaliar o raciocínio nos exercícios

Item 7 do roadmap ("explicar com as próprias palavras"). Estado: design aprovado na conversa, falta o plano.

## Intenção

Hoje o corretor diz, critério por critério, o que a resposta cumpriu. O aluno vê a nota e a régua, mas não vê **onde o raciocínio dele quebrou**. Quando o aluno explica com as próprias palavras, o que importa é achar o elo que não se sustenta e fazer o aluno pensar nele antes de receber a resposta pronta.

Do ponto de vista do aprendizado, ser perguntado sobre o próprio buraco e tentar fechá-lo rende mais do que ler a correção. Essa é a razão do formato abaixo.

## Metas

- Nos exercícios das aulas com resposta em texto corrigida pelo corretor, o corretor:
  - separa a resposta em passos do raciocínio;
  - marca o passo que não se sustenta (o elo mais fraco);
  - devolve **uma** pergunta sobre esse passo, sem dar a resposta.
- O aluno vê a pergunta antes da correção e tem **uma** chance de completar o raciocínio, ou pode pular.
- Depois vem a correção completa: os passos com o elo fraco marcado, os critérios e o padrão de erro, como hoje.
- A segunda resposta recebe um veredito curto ("fechou o buraco" ou "ainda não") e fica gravada junto da avaliação.

## Não metas

- Cartões da revisão. O aluno decidiu: só exercícios.
- Diálogo de várias rodadas. É uma pergunta e uma chance.
- Mudar a nota, a revisão espaçada ou a calibração por causa da segunda resposta.
- Mostrar a segunda resposta em outras telas (trilha, orientador, erros frequentes).
- Recorrigir avaliações antigas para ganharem passos e pergunta.

## Antimetas

- A pergunta entregar a resposta ("você esqueceu de citar a idempotência?"). Ela aponta o passo, não o conteúdo que falta.
- Obrigar o aluno a responder a pergunta para ver a correção. Pular tem que ser um clique.
- A segunda chance melhorar a nota. Se melhorasse, o aluno aprenderia a responder raso na primeira.

## Restrições

- Os dados passam por schemas zod do `core` (regra do projeto). Os campos novos da avaliação são **opcionais**, para as avaliações antigas continuarem válidas.
- O web só importa schemas `.schema.ts` do core e os tipos via `import type` de `@tino/core`.
- Trechos citados da resposta do aluno são literais, validados como a `evidence` dos critérios hoje (`validateGradedItem`).
- A resposta do aluno, inclusive a segunda, é dado e nunca instrução para o corretor (mesma seção de segurança do prompt atual).
- A mudança do prompt muda o fingerprint dos evals. Isso é esperado; não rodar evals nem aceitar o fingerprint sem decisão do aluno.

## Abordagens

1. **Correção que só aponta o elo**: o corretor marca o passo fraco e a tela mostra isso junto da correção, sem pergunta. Barato, mas o aluno lê a resposta pronta e não pensa no buraco.
2. **Diálogo**: o corretor e o aluno trocam mensagens até o buraco fechar. Ensina mais, mas custa várias chamadas, não tem fim claro e mistura correção com tutoria (que já existe no chat).
3. **Escolhida: uma pergunta de volta e uma chance.** O aluno faz o esforço de recuperar o raciocínio uma vez, com custo de no máximo uma chamada extra, e o fluxo tem fim claro. A nota fica com a primeira tentativa, então a avaliação continua honesta.

## O que foi decidido

### Quais exercícios

- Exercícios das aulas (`item.target === "exercise"`) cujo texto vai ao corretor. Vale para todos os tipos (`decidir`, `prever`, `revisar`, `explicar`, `especificar`).
- Sem texto, ou corrigido só pelo core (`gradedBy.by === "core"`), não há passos nem pergunta.
- Se todos os critérios ficaram `atendido`, não há elo fraco nem pergunta. A correção aparece direto, com os passos.

### O que o corretor devolve

Para cada item de exercício, além de `criteria` e `mistake`, o corretor devolve `reasoning`:

- `steps`: de 1 a 6 passos, na ordem da resposta. Cada passo é um trecho **literal** da resposta (`quote`) e, só no passo fraco, uma nota curta dizendo por que não se sustenta (`gap`).
- No máximo um passo fraco.
- `question`: a pergunta sobre o passo fraco, ou `null` quando não há passo fraco. Uma frase, sem dar a resposta.

Validação (decisão minha, não discutida com o aluno):

- `reasoning` inválido (trecho não literal, mais de um passo fraco, pergunta sem passo fraco) **descarta só o `reasoning`**. A nota e os critérios valem do mesmo jeito, e o aluno vê a correção direto, sem pergunta. Um extra opcional não pode derrubar a correção.
- O código, e não só o prompt, impõe a coerência com os critérios: com todos `atendido`, o passo fraco e a pergunta são descartados (os passos ficam). Com algum critério não atendido e sem passo fraco, não há pergunta e a correção aparece direto.

Os cartões continuam sem `reasoning`. O item enviado ao corretor diz se ele deve produzir `reasoning`, porque o lote de `grade-pending.ts` mistura cartões e exercícios.

### O que fica gravado

A avaliação ganha um campo opcional `followUp`:

- `question`, `steps` (com o passo fraco marcado) vindos da correção;
- `reply`, opcional: `{ text, answeredAt, verdict }`, em que `verdict` é `"fechou" | "ainda_nao"` ou `null` quando a segunda correção não aconteceu;
- `skipped: true` quando o aluno pulou.

`score`, `criteria`, `mistake` e a semeadura dos cartões (`seedCards`) vêm só da primeira tentativa, como hoje. Avaliação pendente não tem `followUp`.

### Segunda resposta

- Rota nova: `POST /api/courses/:course/lessons/:lesson/exercise/follow-up`, com `{ text }` ou `{ skip: true }`.
- Só aceita se a avaliação do exercício está `corrigida`, tem `question` e ainda não tem `reply` nem `skipped`. Senão, devolve a avaliação como está (idempotente, como o envio do exercício).
- Com texto, o server pede ao corretor um veredito curto: recebe o enunciado, os critérios, a primeira resposta, o passo fraco, a pergunta e a segunda resposta, e devolve `fechou` ou `ainda_nao` com uma linha de justificativa. Mesmo padrão de três fases de `submit-exercise.ts`: grava na fila, chama o corretor fora dela, aplica relendo.
- Sem corretor (auth, rede, limite), a segunda resposta fica gravada com `verdict: null` e a correção aparece mesmo assim. Não há lote que corrija depois.

### Sem corretor na primeira tentativa

Igual a hoje: a avaliação fica pendente e é corrigida no lote. Quando o lote corrigir, ela ganha `followUp` com a pergunta. A pergunta aparece se o aluno voltar ao exercício e a avaliação ainda não tiver `reply` nem `skipped`.

### Tela do exercício

Depois de enviar, quando a avaliação tem `question` sem `reply` e sem `skipped`:

```
Antes da correção, uma pergunta sobre o seu raciocínio
  "Você disse que a fila garante a entrega. O que acontece se o consumidor cair depois de ler?"
  [ campo de texto ]
  [Enviar]   [Pular e ver a correção]
```

A nota, os critérios e a régua ficam escondidos nesse estado. Depois de enviar ou pular, a correção aparece:

```
Seu raciocínio
  1. "a fila guarda a mensagem"                ok
  2. "então a entrega está garantida"          ← não se sustenta: ler não é processar
  3. "o consumidor confirma no fim"            ok
Sua segunda resposta: "..."                    fechou o buraco
[ nota e critérios, como hoje ]
```

A nota e os critérios já chegam na resposta do envio; escondê-los é só na tela. Num app de um aluno só, isso basta.

### Ao voltar à aula

Decidido pelo aluno: a tela do exercício passa a receber a avaliação já gravada quando a aula abre. Hoje ela só a conhece logo depois de enviar. Com isso:

- a pergunta em aberto reaparece, inclusive a das avaliações corrigidas depois, no lote;
- uma avaliação já respondida ou pulada mostra a correção completa;
- uma avaliação pendente mostra o estado "Correção pendente" de hoje.

A resposta pública da aula continua sem a régua antes de haver resposta (`revealRubric` só depois do envio, como hoje).

## Fica para o construtor

- Os nomes dos campos, do schema de saída do corretor e do método novo (ou não) da `GraderPort` para o veredito da segunda resposta.
- Se o veredito da segunda resposta usa a mesma `runStructuredQuery` com um prompt próprio (`follow-up.system.md`) ou outro formato.
- Como a tela recebe a avaliação já gravada (campo novo na resposta de `GET /api/courses/:course/lessons/:lesson` ou rota própria). A decisão de que ela recebe já foi tomada (ver "Ao voltar à aula").
- Um mockup em `docs/design/mockups/` antes da tela, como nas outras telas.
- Um ADR curto: nota da primeira tentativa, uma pergunta e uma chance, veredito sem efeito na nota.
- Atualizar o `dev:sample` para gerar ao menos uma avaliação com `followUp`.
- Conferir os testes do prompt do corretor e do `run-grading`; o fingerprint dos evals muda. Não rodar evals.
