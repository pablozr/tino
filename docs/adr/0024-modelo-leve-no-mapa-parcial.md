# 0024 — Piloto de modelo mais leve no mapa parcial de conceitos

- **Status:** Proposto
- **Data:** 2026-12-11

## Contexto

O [ADR 0013](0013-modelo-por-tarefa.md) centraliza os modelos por papel. A autoria usa Opus por padrão para aulas, cursos e mapas. No mapa parcial, o plano já tem conceitos e relações que o validador preserva. O autor só completa os itens sem conceitos. Relações válidas ainda podem ser fracas para o aprendizado.

## Decisão proposta

Manter o modelo de autoria atual por padrão e testar Sonnet com `--model-author-map-partial sonnet` nos evals. A variável `TINO_MODEL_AUTHOR_MAP_PARTIAL` permite a mesma seleção por ambiente. A opção só vale quando o plano tem pelo menos um item com conceitos e outro a completar. O reparo, quando necessário, usa a mesma consulta e o mesmo modelo. Mapa novo, curso, aula e juiz continuam com a configuração atual.

O card 97 propõe esforço baixo para os dois tipos de mapa no ADR 0023 (PR #35). Para medir este piloto, comparar Opus e Sonnet com o mesmo esforço, o mesmo juiz e a mesma configuração nas duas variantes. Se as mudanças forem avaliadas em conjunto, medir primeiro Opus no esforço de referência e no esforço proposto. Depois, medir Sonnet no esforço proposto. Assim cada comparação muda um fator.

## Consequências e validação

- `authoring-map-partial` mede preservação dos itens e conceitos, validade e estrutura do grafo. Revisar também a qualidade pedagógica das relações e a frequência de reparos.
- `authoring-map-fresh` e `authoring-level-senior` são controles de escopo para mapa novo e aula complexa.
- Nas medições do card 106, filtrar por caso, papel `author`, prompt `author-map.system` e modelo. Cada registro representa uma tentativa estruturada. Dentro do mesmo caso e tentativa do eval, registros adicionais desse autor indicam reparo. O JSON tem `costUsdEstimate` por tentativa. Em `authoring-map-partial`, que chama só a autoria do mapa e não usa juiz, esse total já inclui rascunho e reparos. Comparar o total por tentativa junto aos tokens e ao número de reparos. O valor do SDK é uma estimativa.
- Retirar a opção do piloto se o mapa parcial regredir, as relações piorarem, os reparos aumentarem ou o custo total não cair. A proposta depende de medição ao vivo e aprovação do Pablo.
