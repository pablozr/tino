# 0013 — Modelo por tarefa, num arquivo só

- **Status:** Aceito (o modelo do chat foi alterado pelo [0014](0014-chat-em-sonnet-5-5-medium.md))
- **Data:** 2026-11-30
- **Decidido por:** Pablo definiu a hipótese inicial; os evals confirmam ou derrubam

## Contexto

Tarefas diferentes pedem custo e qualidade diferentes, e tudo sai da mesma assinatura.

## Decisão

- `packages/agent/src/config/models.config.ts`: sessão `haiku`, chat `sonnet`, autoria de cursos e aulas `opus`, corretor `sonnet` (reservado, Fase 2), juiz dos evals `opus`.
- Sobrescrita por `TINO_MODEL_<PAPEL>` e `--model-<papel>`; `default` usa o padrão da CLI.
- Autoria em modelo próprio por ferramenta: `author_lesson` e `author_course` disparam uma query avulsa com saída estruturada, validada pelo `core`, com um reparo. Sem subagente.

## Consequências

- O chat fica barato; só a escrita de conteúdo usa o modelo mais caro.
- Custo: um subprocesso a mais (cerca de 210 MB) por 30–120 s em cada aula; o turno do chat espera e mostra um aviso de progresso.
- Trocar um padrão muda a impressão digital dos evals e exige nova baseline.

## Alternativa descartada

Chat inteiro em opus (cota de opus em toda mensagem) e subagente pela ferramenta `Agent` (delegação a critério do modelo, stream e replay mais complexos, permissão não verificada).

## Não verificado

Aliases em `Options.model` (documentados só para subagentes no `sdk.d.ts` 0.3.332) e disponibilidade de cada modelo no plano; o primeiro eval ao vivo mostra.
