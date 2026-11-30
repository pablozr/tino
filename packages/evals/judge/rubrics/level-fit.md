---
id: level-fit
criteria:
  - id: matches-profile-level
    description: O nível do conteúdo bate com o nível descrito no perfil do aluno.
    anchors:
      "1": Nível claramente errado (ensina o que o perfil diz que o aluno domina, ou exige o que ele não tem).
      "2": Nível um pouco acima ou abaixo, com partes inadequadas.
      "3": Nível adequado, com pouca personalização ao perfil.
      "4": Nível adequado e personalizado com o que o perfil descreve.
  - id: skips-known-basics
    description: Não gasta tempo com o que o perfil diz que o aluno já sabe.
    anchors:
      "1": Boa parte da aula repete o básico que o aluno já domina.
      "2": Revisões longas de conceitos já dominados.
      "3": Menciona o básico só como ponte curta.
      "4": Parte direto do que o aluno sabe e usa o básico só quando necessário.
  - id: prerequisites-sensible
    description: A ordem das aulas respeita pré-requisitos reais.
    anchors:
      "1": Uma aula depende de conceitos que só aparecem depois, ou que o aluno não tem.
      "2": Salto grande de uma aula para a seguinte.
      "3": Ordem razoável, com um salto pequeno.
      "4": Cada aula se apoia na anterior ou no que o perfil diz que o aluno sabe.
---
Esta rubrica compara o conteúdo criado com o perfil do aluno (`perfil.md`), que vem no material. Sem perfil, avalie contra o pedido do aluno.
