---
title: Filas e idempotência
summary: por que reprocessar uma mensagem não pode cobrar duas vezes
objective: Aplicar o conceito de filas e idempotência a uma decisão de projeto.
minutes: 15
concepts:
  - idempotencia
  - filas
exercise:
  kind: decidir
  prompt: Um consumidor recebe a mesma mensagem de cobrança duas vezes. O que você coloca nele?
  options:
    - Nada, a fila garante entrega única
    - Uma chave de idempotência
    - Um lock global
  rubric:
    expectedOption: 2
    criteria:
      - Justifica a escolha em uma frase
---
## Explicação

Filas costumam entregar pelo menos uma vez. O consumidor precisa tolerar reentrega: uma chave de idempotência por operação faz a segunda tentativa não ter efeito.

## Exemplo

A chave pedido-123-cobranca é gravada junto com a cobrança; ao reprocessar, o consumidor encontra a chave e ignora.
