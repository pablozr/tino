# Calibração de confiança

Item 5 do roadmap. Estado: design aprovado na conversa, falta o plano.

## Intenção

Antes de enviar a resposta de um cartão ou de um exercício, o aluno diz o quanto tem certeza. Comparar a certeza com a nota mostra onde ele acha que sabe e não sabe. O caso que mais importa é "tinha certeza e errou".

A comparação aparece para o aluno e muda o que o app faz.

## Metas

- A certeza é obrigatória em toda resposta nova, de cartão ou de exercício, sem passo extra. Os três botões de certeza são os próprios botões de enviar.
- A trilha ganha o bloco "Certeza x acerto" abaixo de "Erros frequentes". Ele mostra a taxa de acerto por nível de certeza e os conceitos em que o aluno tinha certeza e errou.
- Um acerto marcado como chute não leva o cartão para longe na revisão.
- O orientador vê a mesma comparação no `read_study_state`.

## Não metas

- Mudar o domínio do conceito (`conceptStats` e `conceptLevel` ficam como estão).
- Fazer "tinha certeza e errou" voltar mais cedo. Errar já leva à nota mais baixa do agendador (`Rating.Again`, `review.rules.ts:29`), então não existe "mais cedo" que isso.
- Pedir certeza para avaliações antigas ou migrar o índice SQLite.
- Mostrar a calibração em outras telas além da trilha.

## Antimetas

- Um clique a mais por resposta: se a certeza virar um passo separado, o desenho falhou.
- Um bloco que culpa o aluno. O tom é de dado, igual ao de "Erros frequentes".

## Restrições

- Os dados passam por schemas zod do `core` (regra do projeto).
- O web só importa schemas do core (`@tino/core/api/...`), nunca regras.
- Uma avaliação antiga, sem certeza, continua válida e fica fora da comparação.

## Abordagens

1. **Escolhida: calcular no core a partir das avaliações do vault.** A certeza vira um campo opcional da resposta gravada. Uma função pura no core agrega as avaliações corrigidas da janela. Não precisa de migração, a regra mora num lugar só, e o custo de recalcular a cada leitura é irrelevante para centenas de avaliações.
2. Guardar no índice SQLite, como `recurringMistakes`: exige o schema v6 do índice e espalha a regra em mais um lugar. Só compensaria com volume grande.
3. Descartada: guardar a certeza num arquivo à parte da avaliação. Ela é parte da resposta, e separar as duas abre caminho para desencontro.

## O que foi decidido

### Escala

Três níveis, com valores no schema `"chute" | "acho" | "certeza"`:

| valor     | rótulo no botão   |
|-----------|-------------------|
| `chute`   | "Chutando"        |
| `acho`    | "Acho que sei"    |
| `certeza` | "Tenho certeza"   |

### Dados

- `answerSchema` ganha `confidence: confidenceSchema.optional()` (`assessment.schema.ts`). Fica opcional no arquivo para as avaliações antigas continuarem válidas.
- `submitExerciseRequestSchema` ganha `confidence: confidenceSchema` **obrigatório** (`api.schema.ts`). Como `answerCardRequestSchema` estende esse schema, o cartão herda o campo. O server grava o valor em `answer.confidence` nos dois fluxos (`submit-exercise.ts` e `answer-card.ts`).

### Regra da revisão

- `ratingFor` recebe a certeza (opcional). Com `chute` e nota de acerto (`score >= REVIEW_SCORE.right`), a nota do agendador para em `Rating.Hard` em vez de `Good` ou `Easy`. Nos outros casos nada muda.
- Vale nos três lugares que chamam `ratingFor`:
  - a resposta corrigida pelo core em `answer-card.ts`;
  - a correção em lote em `grade-pending.ts`, que lê `a.answer.confidence`;
  - `seedCards`, quando o exercício semeia os cartões com a primeira nota. O exercício passa a certeza dele.

### Comparação (core)

- Função pura nova no core, no espírito de `conceptStats`. Ela recebe as avaliações e o mapa de aulas (o mesmo `writtenLessonConcepts`/`statsLessons`) e devolve dois resultados:
  - **por nível:** para cada certeza, quantas avaliações corrigidas e quantas acertadas. Acertar é `score >= REVIEW_SCORE.right`;
  - **tinha certeza e errou:** por conceito, quantas avaliações com `certeza` e `score < REVIEW_SCORE.partial`, ordenadas por quantidade. O conceito vem da aula, como em `conceptStats` (aula sem `concepts` entra pelo título).
- Entram só avaliações `corrigida` com `confidence`, dentro da janela de 60 dias (`RECURRING_MISTAKES.windowDays`, ou uma constante própria com o mesmo valor; decisão do construtor).

### Onde aparece

- **Trilha:** o bloco "Certeza x acerto" fica abaixo de "Erros frequentes", com o mesmo visual (`MistakesBlock` é a referência), e some quando não há nenhuma avaliação com certeza. Esboço:

```
Certeza x acerto                          últimos 60 dias
  tenho certeza   acerta 62%  (13 de 21)
  acho que sei    acerta 55%  (6 de 11)
  chutando        acerta 40%  (2 de 5)
Tinha certeza e errou
  Consistência                 3 vezes
  Filas                        2 vezes
```

- **Orientador:** o `read_study_state` ganha um bloco curto com as mesmas duas partes, marcado como dado.
- **Telas de resposta:** em `ReviewCardView.tsx` e `Exercise.tsx`, o botão "Enviar" vira os três botões de certeza. Os três ficam desabilitados nas mesmas condições do enviar de hoje.

## Fica para o construtor

- Endpoint próprio por curso (`GET /api/courses/:course/calibration`, como o de erros) ou um campo novo na resposta da trilha. O endpoint próprio segue o padrão de `mistakes.routes.ts` e não mexe no contrato de `/trail`.
- Os nomes da função do core, do schema de resposta e do componente.
- O formato exato do bloco do orientador. Conferir o `read-tools.test.ts`; o fingerprint dos evals muda e isso é esperado. Não rodar evals.
- Atualizar o `dev:sample` para gerar avaliações com certeza, para o bloco aparecer no vault de exemplo.
- Um mockup em `docs/design/mockups/` antes da tela, como foi feito com os erros.
- Os ADRs: um curto registrando a escala, a regra do chute e o cálculo sem índice.
