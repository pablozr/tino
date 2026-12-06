# 0021 — Calibração de confiança: escala, limite do chute e cálculo sem índice

- **Status:** Aceito
- **Data:** 2026-12-06
- **Decidido por:** Pablo (design aprovado em 2026-12-06)

## Contexto

A avaliação guardava a nota, mas não o quanto o aluno tinha certeza ao responder. Sem isso, o app não distingue o acerto sólido do chute que deu certo, nem mostra os conceitos em que o aluno tinha certeza e errou. O [design da calibração de confiança](../superpowers/specs/2026-12-06-calibracao-de-confianca-design.md) liga a resposta, a revisão e a trilha. Este ADR complementa a nota do agendador do [0018](0018-fsrs-cartoes-e-avaliacoes.md) e os erros recorrentes do [0020](0020-dominio-revisao-e-padroes-de-erro.md).

## Decisão

- **Escala de três níveis.** `confidence` vale `chute`, `acho` ou `certeza`, com os rótulos "Chutando", "Acho que sei" e "Tenho certeza".
- **Opcional no arquivo, obrigatório na API.** `answer.confidence` é opcional em `answerSchema`, para as avaliações antigas continuarem válidas. `submitExerciseRequestSchema` exige o campo, e `answerCardRequestSchema` o herda. O server grava o valor em `answer.confidence` nos dois fluxos.
- **Chute limita o acerto a Hard.** Com `chute` e nota de acerto (`score >= REVIEW_SCORE.right`), `ratingFor` devolve `Rating.Hard` em vez de `Good` ou `Easy`. A regra vale nos três pontos que chamam `ratingFor`: `answer-card.ts`, `grade-pending.ts` (que lê `a.answer.confidence`) e `seedCards`, quando o exercício semeia os cartões com a primeira nota. Erro e nota parcial ficam como estavam.
- **Cálculo puro no core, sem índice.** `confidenceCalibration` agrega as avaliações corrigidas do vault, sem tocar no índice SQLite e sem `SCHEMA_VERSION` 6. Acertar é `score >= 80`; errar é `score < 50`. Entram só avaliações corrigidas, com nota e com certeza, dentro da janela.
- **Janela e teto próprios.** `CALIBRATION = { windowDays: 60, limit: 5 }`, separada de `RECURRING_MISTAKES`. Os níveis saem sempre três, na ordem certeza, acho, chute. "Tinha certeza e errou" conta em cada conceito da aula (aula sem `concepts` entra pelo título), ordena por contagem e depois por nome, e corta em 5, sem mínimo.
- **Endpoint próprio.** `GET /api/courses/:course/calibration`, em `calibration.routes.ts`, sem mexer em `/trail`. O curso vem do mapa de aulas. A API devolve a chave do conceito, e o web resolve o rótulo pelos nós da trilha, caindo na chave.
- **Atalhos Alt+1 a Alt+3.** Os três botões de certeza são os botões de enviar, com a tecla lida por `event.code` (`Digit1` a `Digit3`). O Ctrl+Enter sai das duas telas.
- **"Não sei" é chute.** No cartão de texto, "Não sei" envia a resposta vazia com `chute`.
- **Orientador.** `read_study_state` ganha o bloco "Certeza x acerto" depois de "Erros recorrentes", marcado como dado e não instrução, e omitido quando não há dado.

## Consequências

- O cartão de seleção passa a ter duas ações: escolher a opção e depois a certeza. A opção só seleciona, e os botões de certeza enviam.
- As avaliações anteriores à calibração ficam fora da comparação. O bloco só enche conforme o aluno responde.
- Um chute certo volta antes na revisão (Hard em vez de Good ou Easy), mesmo com nota alta.
- O cálculo lê todas as avaliações do vault a cada consulta. É barato para centenas de avaliações; com volume grande, o caminho é um índice v6.
- Um cliente web antigo, sem `confidence`, recebe 400 ao responder. O desktop empacota o web do mesmo build.
- O Alt+dígito pode colidir com o navegador (troca de aba no Firefox em Linux) ou com o menu do Electron; o `preventDefault` reduz o risco.
- Muda a impressão digital dos evals, porque o `read_study_state` ganha um bloco. O `check:evals` acusa drift até uma rodada ao vivo aprovada regravar a baseline.
