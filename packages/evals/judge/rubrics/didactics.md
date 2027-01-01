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
  - id: mechanism
    description: A aula mostra por que a ideia funciona, em passos de causa e efeito, e não só o que ela é ou como usar.
    anchors:
      "1": Só define, lista regras ou recomenda uma prática, sem causa.
      "2": Dá um motivo genérico ("é mais seguro", "melhora a consistência") sem mostrar o que acontece por dentro.
      "3": Mostra a cadeia de causa e efeito, com um elo importante faltando.
      "4": Mostra a cadeia inteira, e dela o aluno consegue deduzir o que muda quando uma condição muda.
  - id: complete-case
    description: Um caso concreto vai do começo ao fim, com números, trechos ou frases reais, e chega a uma conclusão.
    anchors:
      "1": Sem caso, ou caso que contradiz a explicação.
      "2": Caso só citado ou abstrato, sem dados que dê para acompanhar.
      "3": Caso concreto, mas que pula uma etapa necessária para chegar à conclusão.
      "4": Caso concreto em que cada etapa pode ser conferida pelo aluno.
  - id: limit
    description: A aula diz em que condição a ideia deixa de valer ou deixa de resolver.
    anchors:
      "1": Nenhum limite, ou a ideia vendida como sempre certa.
      "2": Ressalva vaga ("depende do caso", "nem sempre é ideal").
      "3": Limite específico, sem dizer o que acontece ali.
      "4": Limite específico, com a condição e a consequência.
  - id: alternative
    description: A aula compara com uma alternativa real e diz o que se ganha e o que se perde na troca.
    anchors:
      "1": Nenhuma alternativa.
      "2": Alternativa só citada, ou só a errada, sem troca.
      "3": Alternativa real com só um lado da troca.
      "4": Alternativa real, com ganho, perda e quando preferir cada uma.
  - id: checks-new-case
    description: As checagens cobram a ideia em um caso que a aula ainda não resolveu.
    anchors:
      "1": Sem checagem, ou checagem que pede a definição.
      "2": Repete o caso já resolvido, ou a resposta está escrita no texto.
      "3": Caso novo só na aparência, com a mesma conta ou decisão do exemplo.
      "4": Caso novo em que uma condição mudou e o aluno precisa refazer o raciocínio.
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
---
Esta rubrica avalia as aulas criadas pelo orientador, lidas em markdown.

- Tamanho não pontua, para mais nem para menos. Frase a mais que não acrescenta causa, dado, limite ou troca vale zero.
- Texto claro, correto e bem organizado não compensa falta de conteúdo: dê a nota 1 ou 2 no critério que faltou.
- Procure cada item na aula inteira, em qualquer seção. Cite o trecho que o comprova. Sem trecho, a nota é 1.
- O aluno nunca digita código. Mostrar código para ler, julgar ou prever está certo. Pedir que ele escreva código reprova `exercise-tests-objective`.
