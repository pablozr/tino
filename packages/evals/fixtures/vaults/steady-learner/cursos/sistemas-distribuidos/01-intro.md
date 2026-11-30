---
title: Introdução
summary: o que muda quando o sistema tem mais de uma máquina
objective: Aplicar o conceito de introdução a uma decisão de projeto.
minutes: 15
concepts:
  - sistemas-distribuidos
  - falhas-parciais
exercise:
  kind: decidir
  prompt: Dois serviços trocam mensagens pela rede e um deles para de responder. O que você assume primeiro?
  options:
    - Que ele caiu
    - Que você não sabe se ele caiu ou se a rede falhou
    - Que a mensagem foi entregue
  rubric:
    expectedOption: 2
    criteria:
      - Justifica a escolha em uma frase
---
## Explicação

Em um sistema distribuído, falhas são parciais: parte dos componentes falha enquanto o resto continua. Não há como distinguir um serviço lento de um serviço caído apenas pelo silêncio.

## Exemplo

Um serviço de pagamentos não responde em 2 segundos. Ele pode ter cobrado o cartão e perdido a resposta.
