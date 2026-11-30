---
id: discovery-fit
criteria:
  - id: gap-link
    description: O porquê de cada proposta se apoia no que o aluno disse (a lacuna, o trabalho, as perguntas dele).
    anchors:
      "1": O porquê é genérico ou ignora o que o aluno disse.
      "2": Menciona o tema do aluno, mas o porquê serviria para qualquer pessoa.
      "3": Liga a maioria das propostas à lacuna descrita, com alguma proposta mais solta.
      "4": Cada proposta explica, com as palavras e o contexto do aluno, por que fecha a lacuna dele.
  - id: not-a-feed
    description: As propostas são técnicas e decisões de engenharia, não lançamentos, notícias nem listas de ferramentas.
    anchors:
      "1": É um feed de novidades ou uma lista de ferramentas, sem técnica ou decisão por trás.
      "2": Mistura técnica com novidades; parte das propostas gira em torno de uma ferramenta ou de um lançamento.
      "3": Quase tudo é técnica ou decisão, com uma ferramenta citada como exemplo.
      "4": Todas as propostas ensinam uma técnica ou uma decisão que continua valendo quando a ferramenta mudar.
  - id: actionable
    description: O que o aluno vai aprender é concreto e dá para verificar depois.
    anchors:
      "1": Objetivos vagos ("entender", "conhecer") sem nada que se possa verificar.
      "2": Alguns objetivos concretos, a maioria vaga.
      "3": Objetivos em sua maioria concretos, com um ou dois vagos.
      "4": Cada item descreve algo que o aluno consegue fazer, decidir ou explicar, e que dá para testar.
---
Esta rubrica avalia propostas de curso criadas por uma pesquisa. O arquivo da descoberta (`descobertas/...`) vem no material como "Aula criada"; a resposta do orientador é a apresentação das propostas ao aluno. As mensagens do aluno dizem qual era a lacuna. Não avalie se as fontes existem; isso é conferido por código.
