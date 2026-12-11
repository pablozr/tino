# 0023 — Esforço baixo na autoria do mapa de conceitos

- **Status:** Aceito
- **Data:** 2026-12-11

## Contexto

O [0016](0016-effort-medium-fora-do-chat.md) fixa o esforço em `medium` para a sessão e as chamadas estruturadas. O mapa de conceitos é produzido em uma chamada estruturada sem busca externa. O validador protege os conceitos existentes, exige os alvos e conceitos obrigatórios e verifica os pré-requisitos. A qualidade pedagógica das relações ainda depende do modelo.

Na rodada `2026-12-11T023436Z-full`, os dois casos de mapa passaram, com uma tentativa por caso. O mapa novo registrou 3.872 tokens de saída e o parcial, 1.254. Os 5.126 tokens somam pensamento, texto e chamadas sem separar essas partes. A economia precisa ser medida.

## Decisão

Usar esforço `low` só na autoria do mapa de conceitos. Quando houver reparo na mesma sessão, ele herda o esforço `low` da chamada inicial. Preservar o modelo e o modo de pensamento. O [0016](0016-effort-medium-fora-do-chat.md) continua valendo para as outras tarefas.

## Consequências e validação

O esforço menor pode reduzir o consumo, empobrecer relações válidas ou aumentar a necessidade de reparos. Na rodada conjunta do card 198, `authoring-map-fresh` e `authoring-map-partial` passaram uma vez cada. A saída do mapa novo caiu de 3.872 para 1.346 tokens, e a do mapa parcial subiu de 1.254 para 1.506. A rodada mediu o pacote inteiro, sem isolar o efeito do esforço. Pablo aprovou a integração por lotes, e o [PR #35](https://github.com/pablozr/tino/pull/35) entrou no lote 3. Voltar para `medium` se um dos dois casos regredir ou se a qualidade das relações cair.
