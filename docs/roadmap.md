# Roteiro: ideias para depois do núcleo

Ideias aprovadas em conversa, mas fora do núcleo da Fase 1. Nada aqui tem código. A ordem é a sugerida, não um compromisso.

## Núcleo que vem antes (Fase 1)

Sessão do dia, player de aula, orientador com ferramentas, Quadro, índice SQLite (arquivos, busca e estatísticas), evals do orientador e CI. Só depois disso entram os itens abaixo.

## Conhecimento

1. **Grafo de conceitos.** Conceitos e ligações de pré-requisito ("closures depende de escopo"), em duas tabelas do SQLite. O orientador usa o grafo para escolher a próxima aula e para dizer o que falta de base.
2. **Domínio por conceito, com esquecimento.** Cada conceito tem um nível que sobe com acerto e cai com o tempo sem prática. Substitui a contagem de aulas concluídas como medida de progresso.
3. **Repetição espaçada por conceito.** A sessão do dia mistura revisão do que está prestes a ser esquecido com conteúdo novo.
4. **Registro de erros recorrentes.** Cada resposta errada é classificada num padrão ("confunde referência com cópia"). O orientador ataca o padrão e o app mostra os erros mais frequentes.
5. **Calibração de confiança.** Antes de responder, o aluno marca o quanto tem certeza. Comparar certeza com acerto mostra onde ele acha que sabe e não sabe.
6. **Evidência dos projetos reais.** O agente liga conceitos ao código do aluno. Uso em projeto conta como evidência de domínio mais forte que acerto em exercício.
7. **Explicar com as próprias palavras.** Exercício opcional em que o aluno explica o conceito e o agente corrige pela régua.

Os itens 1 a 4 usam as mesmas tabelas e fazem sentido juntos. Os itens 5 e 6 ficam para uma fase seguinte.

## Agente

- **Guias sob demanda (skills).** O guia de "como escrever uma boa aula" sai do prompt de sistema e vira um documento que o orientador só carrega quando vai criar aula. Mantém o prompt curto e deixa cada guia versionado e medido pelos evals.
- **Destilação de habilidade.** Um modelo forte escreve um lote de aulas excelentes; os padrões viram guia e exemplos para um modelo mais barato. Os evals dizem se o barato com guia chega perto do forte. Depende de já existir linha de base.
- **Servidor MCP do Tino para fora do app.** As mesmas ferramentas (criar curso, escrever aula, ler estado, buscar) expostas para o Claude Code e o Claude Desktop, para estudar sem abrir o app.

## Engenharia

- **Proteção do `main`** com fluxo de branch e PR.
- **Cobertura de testes** no CI e no README.
- **Releases e changelog automáticos** a partir dos Conventional Commits.
- **Empacotamento do Electron** (decisão em aberto no ADR 0001).
- **Evals de injeção por repositório e por página web**, quando o app ler repositórios e a web.
