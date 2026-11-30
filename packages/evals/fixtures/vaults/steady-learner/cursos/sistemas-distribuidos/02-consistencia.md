---
title: Consistência
summary: o que cada réplica enxerga e quando
objective: Aplicar o conceito de consistência a uma decisão de projeto.
minutes: 15
concepts:
  - consistencia
  - replicas
exercise:
  kind: decidir
  prompt: Um usuário atualiza o perfil e recarrega a página, mas vê o dado antigo. Qual garantia faltou?
  options:
    - Leitura do que você mesmo escreveu
    - Durabilidade
    - Atomicidade
  rubric:
    expectedOption: 1
    criteria:
      - Justifica a escolha em uma frase
---
## Explicação

Consistência eventual permite que réplicas divirjam por um tempo. Garantias mais fortes custam latência e disponibilidade.

## Exemplo

Uma leitura enviada a uma réplica atrasada devolve o valor de antes da escrita.
