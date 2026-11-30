---
id: didactics
criteria:
  - id: objective-clear
    description: O objetivo da aula é uma capacidade observável, não um tema.
    anchors:
      "1": Objetivo ausente ou apenas um tema ("entender filas").
      "2": Objetivo existe, mas não dá para saber se o aluno o atingiu.
      "3": Objetivo observável, porém amplo para o tempo da aula.
      "4": Objetivo observável, do tamanho certo para o tempo da aula.
  - id: explanation-correct
    description: A explicação está tecnicamente correta e é coerente com o objetivo.
    anchors:
      "1": Contém erro técnico que levaria o aluno a uma conclusão falsa.
      "2": Sem erro grave, mas imprecisa ou fora do objetivo.
      "3": Correta e coerente, com alguma imprecisão pequena.
      "4": Correta, precisa e focada no objetivo.
  - id: example-concrete
    description: O exemplo é concreto, realista e ilustra o objetivo.
    anchors:
      "1": Sem exemplo, ou exemplo que contradiz a explicação.
      "2": Exemplo abstrato ou de brinquedo que não ilustra o objetivo.
      "3": Exemplo concreto, mas distante de situações reais de trabalho.
      "4": Exemplo concreto e realista que ilustra exatamente o objetivo.
  - id: exercise-tests-objective
    description: O exercício só é acertado por quem atingiu o objetivo e se resolve sem digitar código.
    anchors:
      "1": O exercício não tem relação com o objetivo ou exige digitar código.
      "2": Relacionado, mas dá para acertar sem entender o objetivo (chute, opção óbvia).
      "3": Testa o objetivo, mas as opções ou o enunciado são ambíguos.
      "4": Testa o objetivo com enunciado e opções claros, sem digitar código.
  - id: rubric-checkable
    description: Os critérios de correção do exercício podem ser verificados na resposta do aluno.
    anchors:
      "1": Sem critérios, ou critérios subjetivos demais para checar.
      "2": Critérios parcialmente checáveis.
      "3": Critérios checáveis, mas redundantes ou pouco específicos.
      "4": Critérios curtos, específicos e checáveis na resposta.
  - id: fits-minutes
    description: O conteúdo cabe nos minutos declarados pela aula.
    anchors:
      "1": Claramente impossível no tempo declarado.
      "2": Aperto grande; só cabe com pressa.
      "3": Cabe, com pouca folga.
      "4": Cabe com folga confortável sem parecer vazio.
---
Esta rubrica avalia as aulas criadas pelo orientador, lidas em markdown. O aluno estuda sem escrever código: exercícios que pedem digitar código reprovam `exercise-tests-objective`.
