# 0014 — Chat em Sonnet 5.5 com esforço medium

- **Status:** Aceito (o chat voltou ao esforço padrão e o medium passou a valer fora dele pelo [0016](0016-effort-medium-fora-do-chat.md))
- **Data:** 2026-11-30
- **Decidido por:** Pablo

## Contexto

O [0013](0013-modelo-por-tarefa.md) pôs o chat no apelido `sonnet`, com o esforço padrão do SDK. A conversa é interativa: pede resposta rápida, e cada turno gasta a cota da assinatura.

## Decisão

- `DEFAULT_MODELS.chat` passa a `claude-sonnet-5-5` (era `sonnet`).
- `CHAT_EFFORT = "medium"` em `models.config.ts`, repassado por `buildToolOptions` só na conversa ao vivo (`openLive`), ou seja, no chat e na entrevista inicial.
- Sessão, autoria, corretor e juiz seguem como no 0013 e não recebem `effort`.

## Consequências

- Respostas mais rápidas e menos cota gasta por turno.
- Trocar o modelo ou o esforço muda a impressão digital dos evals e exige nova baseline; ainda não há baseline ao vivo gravada.
- `TINO_MODEL_CHAT` e `--model-chat` continuam valendo; o esforço não tem sobrescrita.
