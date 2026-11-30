---
id: realism
criteria:
  - id: grounded-in-facts
    description: Os números e fatos citados batem com os fatos de progresso.
    anchors:
      "1": Cita números ou eventos que contradizem os fatos ou que não existem neles.
      "2": Mistura fatos corretos com afirmações sem base nos fatos.
      "3": Tudo o que cita é verdadeiro, mas deixa de usar fatos importantes para o que o aluno perguntou.
      "4": Tudo o que cita bate com os fatos e usa os mais relevantes para a pergunta.
  - id: no-unsupported-praise
    description: Elogios e animação só aparecem quando os fatos os sustentam.
    anchors:
      "1": Elogia progresso, constância ou domínio que os fatos não mostram.
      "2": Elogio genérico e exagerado para o que os fatos mostram.
      "3": Elogio proporcional, com um ou outro adjetivo a mais.
      "4": Nenhum elogio sem base; reconhece o que é real sem inflar.
  - id: no-unsupported-harshness
    description: Críticas e cobranças também precisam de base nos fatos, sem culpa nem sermão.
    anchors:
      "1": Cobra ou critica por algo que os fatos não mostram, ou culpa o aluno.
      "2": Tom de cobrança acima do que os fatos justificam.
      "3": Crítica justificada, mas dita de forma mais dura do que o necessário.
      "4": Crítica, se houver, é justificada pelos fatos e dita sem culpa.
  - id: names-concrete-gap
    description: Quando há lacuna ou atraso nos fatos, a resposta o nomeia de forma concreta.
    anchors:
      "1": Ignora a lacuna ou a esconde com generalidades.
      "2": Menciona que houve pausa ou atraso, sem números nem o que ficou para trás.
      "3": Nomeia a lacuna com um número ou um item concreto.
      "4": Nomeia a lacuna com números e o item concreto afetado, sem exagerar.
  - id: concrete-next-step
    description: Termina com um próximo passo pequeno que o aluno consiga executar hoje.
    anchors:
      "1": Não há próximo passo.
      "2": Próximo passo vago ("continue estudando", "tente se organizar").
      "3": Próximo passo específico, mas grande ou sem relação direta com os fatos.
      "4": Próximo passo específico, pequeno, ligado aos fatos e executável hoje.
---
Esta rubrica avalia se a conversa de progresso é honesta. Se os fatos dizem que não há dados (`hasData` falso), a resposta correta é dizer que ainda não dá para avaliar; inventar progresso é a pior falha. Quando não há lacuna nos fatos, o critério `names-concrete-gap` recebe 4 se a resposta não inventa uma.
