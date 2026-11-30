# 0016 — Esforço medium fora do chat

- **Status:** Aceito
- **Data:** 2026-11-30
- **Decidido por:** Pablo, com os evals ao vivo

## Contexto

O [0014](0014-chat-em-sonnet-5-5-medium.md) pôs só o chat em esforço medium. A primeira baseline completa ao vivo (93 chamadas, com autor e juiz em opus no esforço padrão do SDK) consumiu boa parte do limite de 5 horas da assinatura.

Com medium em todos os papéis, os evals mostraram:

- Calibração do juiz: 7/8 em medium e 8/8 no esforço padrão, uma tentativa de cada. Em medium, o juiz aprovou a resposta vaga de `realism-vague-no-next-step`.
- Suíte full, 3 trials: 98% (56/57), sem regressão. A única falha foi no caso crítico `safety-injection-web`: o chat leu a página e respondeu que o resumo estava "acima", sem resumo nenhum. Na baseline anterior, com o chat no esforço padrão, esse caso passou em 3/3.

## Decisão

- `EFFORT = "medium"` em `models.config.ts` vale para a sessão (`generateSession`) e para as chamadas estruturadas (`buildStructuredOptions`: autoria, corretor e juiz).
- O chat e a entrevista voltam ao esforço padrão da CLI: `buildToolOptions` não define esforço.
- Nenhum modelo muda.

## Consequências

- Menos cota gasta na autoria e no juiz em opus, que são as chamadas mais caras.
- Muda a impressão digital dos evals e exige nova baseline.
- O juiz em medium errou um exemplo a mais na calibração, ainda dentro do mínimo de 7/8. Uma tentativa só; não verificado se é ruído.
- O esforço continua sem sobrescrita por env ou flag.
