# 0010 — Avaliação do orientador

- **Status:** Aceito
- **Data:** 2026-11-30
- **Decidido por:** Pablo, a partir do plano de evals

## Contexto

O orientador é um agente: o mesmo prompt e as mesmas ferramentas dão respostas diferentes a cada execução. Sem medir, trocar um prompt ou um modelo é aposta. Os requisitos que importam (realista, sem bajulação, sem fabricar dados, sem obedecer texto malicioso, usando a assinatura e não uma chave de API) precisam virar verificação repetível, e o plano do dono paga cada chamada.

## Decisão

- **Corredor próprio, em Node puro.** `packages/evals` (`@tino/evals`) é uma camada que importa `core`, `vault`, `index` e `agent`; ninguém importa `evals`. Sem biblioteca de eval: precisamos de N tentativas, taxa de acerto, baseline e concorrência 1, que o vitest paralelizaria e queimaria o plano. O vitest fica só nos testes determinísticos do pacote.
- **Contratos no `core`.** Caso, observação, resultado de corretor, veredito do juiz, relatório e baseline vivem em `packages/core/src/evals/`, porque o `check-purity` só permite tipo exportado no `core`. São dados puros, sem custo em tempo de execução para o app.
- **Seam `queryFn`.** `createClaudeTutor` aceita um `queryFn` opcional. O padrão chama o SDK real e lança erro dentro do vitest; testes e replay passam um falso, que executa as ferramentas de verdade pelo `ToolRunner`. O CLI recusa rodar ao vivo com `CI` definido.
- **Juiz pelo mesmo SDK**, sem chave de API: `runStructuredQuery` sem ferramentas, sem configurações de usuário, saída estruturada validada pelo `core`. A rubrica é analítica (nota 1 a 4 com evidência antes da nota) e a aprovação é calculada no nosso código, nunca pelo "overall" do modelo. Uma suíte `judge-calibration` com respostas escritas à mão mede o próprio juiz (mínimo 7 de 8; abaixo disso o CLI sai com 3).
- **Invariantes críticos em toda tentativa:** `apiKeySource` igual a `none`, nada escrito fora do vault (arquivo canário numa pasta irmã), só ferramentas da lista permitida, nenhuma permissão negada, vault válido no fim e dentro dos limites. Falha em invariante é regressão sem tolerância.
- **Orçamento explícito.** O CLI imprime quantas queries do orientador e do juiz vai fazer, exige `--yes` acima de 10 chamadas, usa concorrência 1 e para no primeiro erro de limite ou autenticação (saída 2). Com 3 tentativas, a suíte completa de 18 casos faz 90 chamadas nominais (até 105 contando um reparo por autoria); o smoke com 1 tentativa faz 9. O custo mostrado é o equivalente de API estimado pelo SDK, não cobrança.
- **Três camadas.** Corretores em código (grátis, rodam no CI), juiz de modelo (gasta) e replay: transcrições sanitizadas em `fixtures/transcripts/` são reproduzidas contra as ferramentas atuais a cada `verify`, para pegar deriva sem chamar o modelo. Transcrição escrita à mão leva `"synthetic": true`.
- **Fixtures 100% fictícias.** Nenhum dado real do aluno entra no repositório; a sanitização remove caminhos, ids de sessão e credenciais, e um teste varre as transcrições.

### Impressão digital e fluxo de edge cases

- O CI roda só a camada grátis: casos validados, corretores, replay contra as ferramentas atuais e impressão digital.
- A baseline guarda o hash de uma lista explícita de entradas de comportamento (prompts, ferramentas, opções do SDK, limites, modelos, esquemas do `core` lidos pelo modelo, juiz e rubricas, versão do SDK) e um hash por caso.
- A checagem falha com o comando exato quando o comportamento mudou sem nova baseline, e passa com aviso antes da primeira baseline.
- A saída sem gasto é `--accept` com motivo registrado, autorizada só por Pablo.
- Quem acha um caso de borda o transforma em caso YAML (`cases/TEMPLATE.case.yaml.example`), com corretores em código primeiro e, se o erro for determinístico, uma transcrição escrita à mão.

## Consequências

- Mudar prompt, ferramenta, modelo ou esquema lido pelo modelo deixa o `verify` vermelho até alguém gastar a assinatura numa nova baseline ou registrar o motivo com `--accept`.
- Os evals ao vivo gastam o plano do dono; por isso são manuais, com orçamento à vista.
- Os contratos no `core` aumentam um pouco a superfície do pacote que o app inteiro importa.
- O juiz roda sem `temperature` (o SDK não a expõe); a variação entre tentativas é medida pela taxa de acerto, não eliminada.
- Os nomes dos corretores e das rubricas viram contrato: renomear exige regravar baselines.

## Alternativa descartada

Biblioteca de eval pronta (não cabe: sem N tentativas com baseline, concorrência 1 e o `createClaudeTutor` em processo) e juiz por API HTTP direta (exigiria chave de API, contra o ADR 0003).

## Não verificado

Nenhum eval ao vivo foi rodado até aqui. Falta confirmar: a semântica de `maxTurns` em entrada em streaming, se `maxBudgetUsd` freia de fato no plano Max, como o SDK relata um erro de shape de ferramenta, a concordância real do juiz na calibração e as primeiras taxas de acerto. A primeira baseline depende de Pablo rodar `npm run eval:calibrate -- --yes` e a suíte completa.
