---
title: Replicação com líder
summary: como o líder confirma escritas e como as réplicas podem atrasar
objective: Escolher quando esperar uma confirmação da réplica antes de responder ao cliente.
minutes: 20
concepts:
  - replicacao-lider
prerequisites:
  - 02-consistencia
exercise:
  kind: decidir
  prompt: Uma cobrança confirmada precisa sobreviver à falha isolada do líder. Qual política atende ao requisito?
  options:
    - Confirmar assim que o líder gravar
    - Confirmar depois de gravar no líder e em pelo menos uma réplica elegível
    - Confirmar com base no último backup
  answerLabel: Por quê?
  rubric:
    expectedOption: 2
    criteria:
      - A resposta explica que a promoção precisa preservar a cópia que já recebeu a escrita.
cards:
  - id: c1
    kind: selecao
    prompt: O líder confirma a escrita antes de enviá-la à réplica. Qual é o risco se o líder parar de vez?
    options:
      - Nenhum, porque o cliente recebeu a confirmação
      - A réplica promovida pode não ter a escrita confirmada
      - A réplica sempre recupera a escrita a partir do pedido anterior
    rubric:
      expectedOption: 2
      criteria:
        - Reconhece que a réplica pode não ter recebido a escrita.
  - id: c2
    kind: texto
    prompt: Explique em uma frase o que é o atraso de replicação.
    rubric:
      criteria:
        - Diz que a réplica ainda não aplicou todas as escritas aceitas pelo líder.
  - id: c3
    kind: texto
    prompt: Uma réplica lenta participa da confirmação de cada pagamento. Qual é o efeito para o cliente?
    rubric:
      criteria:
        - Relaciona o tempo de espera pela réplica à latência percebida pelo cliente.
---
## Explicação

O líder aceita as escritas e envia seu log às réplicas, que aplicam as operações na mesma ordem. Uma réplica atrasada pode devolver um valor anterior se atender a leitura.

Na replicação assíncrona, o líder pode confirmar antes de uma réplica receber a escrita. Isso reduz a latência, mas uma falha definitiva pode deixar a réplica promovida sem uma escrita que o cliente já considerava concluída. Esperar que uma réplica elegível grave a escrita adiciona latência e dá à promoção uma cópia que preserva a operação.

## Exemplo

A Loja Aurora, um serviço fictício, espera a gravação da cobrança no líder e em uma réplica antes de responder. Se perder o líder, promove uma réplica que contém o log confirmado. Para métricas de visita, aceita confirmação assíncrona e a possível perda dos eventos mais recentes.
