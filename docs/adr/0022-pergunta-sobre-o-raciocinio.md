# 0022 — Pergunta sobre o raciocínio: uma pergunta, uma chance, nota só da primeira tentativa

- **Status:** Aceito
- **Data:** 2026-12-06
- **Decidido por:** Pablo (design aprovado em 2026-12-06)

## Contexto

O corretor diz, critério por critério, o que a resposta do exercício cumpriu. O aluno vê a nota e a régua, mas não vê onde o raciocínio dele quebrou. O [design de avaliar o raciocínio nos exercícios](../superpowers/specs/2026-12-06-explicar-raciocinio-design.md) faz o corretor separar a resposta em passos, marcar o elo mais fraco e devolver uma pergunta sobre ele, sem entregar a resposta. Este ADR complementa a avaliação em lote do [0018](0018-fsrs-cartoes-e-avaliacoes.md) e a calibração do [0021](0021-calibracao-de-confianca.md).

## Decisão

- **Nota só da primeira tentativa.** Nota, critérios, padrão de erro, semeadura dos cartões e calibração vêm da primeira resposta. A segunda resposta não muda nada disso. Se mudasse, o aluno aprenderia a responder raso na primeira.
- **Uma pergunta e uma chance.** A avaliação ganha o campo opcional `followUp`, com `steps`, `question` e, depois, `reply` ou `skipped`. Pular é um clique. Não há diálogo de várias rodadas.
- **Correção escondida só na tela.** A nota e a régua já chegam na resposta do envio. A tela as esconde enquanto a pergunta está em aberto. Num app de um aluno só, isso basta.
- **Veredito sem efeito na nota.** O veredito da segunda resposta é `fechou`, `ainda_nao` ou `null` (quando o corretor não respondeu). Não há lote que corrija a segunda resposta depois.
- **Só exercícios, via `withReasoning`.** O item enviado ao corretor leva `withReasoning`, e só `exerciseGradeItem` o liga. O lote de `grade-pending.ts` mistura cartões e exercícios, e os cartões ficam sem `reasoning`.
- **Reasoning inválido descarta só ele.** Trecho não literal, mais de um passo fraco ou pergunta sem passo fraco jogam fora o `reasoning`. A nota e os critérios valem do mesmo jeito. A coerência com os critérios fica em `validateGradedItem`: com todos `atendido`, saem o passo fraco e a pergunta, e os passos ficam.
- **Veredito pela porta do corretor.** A `GraderPort` ganha `checkFollowUp`. Ele usa um prompt próprio, `runStructuredQuery` com `kind: "grader"` e o mesmo modelo do corretor. A justificativa do veredito não é gravada.
- **A aula traz o resultado.** O `GET` da aula passa a devolver `exerciseResult` (a avaliação e a régua, ou `null` antes da resposta). A pergunta em aberto reaparece ao voltar à aula, inclusive a das avaliações corrigidas depois no lote.

## Consequências

- Cada pergunta respondida custa uma chamada a mais ao corretor.
- A mudança do prompt do corretor muda a impressão digital dos evals. O `check:evals` acusa drift até uma rodada ao vivo aprovada regravar a baseline.
- As avaliações antigas ficam sem passos e sem pergunta. Não são recorrigidas.
- Sem corretor na segunda resposta, ela fica gravada com `verdict: null` e a correção aparece mesmo assim.
- A régua sai pela API antes da pergunta. Isso é aceito num app de um aluno só, e a API continua escondendo a régua antes de qualquer resposta.
