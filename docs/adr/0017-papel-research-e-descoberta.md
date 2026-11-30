# 0017 — Papel `research` e descoberta de assuntos

- **Status:** Aceito
- **Data:** 2026-11-30
- **Decidido por:** Pablo (design aprovado em 2026-11-30)

## Contexto

Para começar um assunto novo, o aluno precisava chegar sabendo o que estudar. O [design da descoberta de assuntos](../superpowers/specs/2026-11-30-descoberta-de-assuntos-design.md) inverte isso: o aluno descreve uma lacuna, o tutor pesquisa e volta com duas ou três propostas de curso, e só depois da escolha o `author_course` cria o curso.

Deixar o próprio chat pesquisar disputa as rodadas de ferramenta do turno com a conversa, enche o contexto do chat com páginas da web e não gera saída que dê para validar ou medir.

## Decisão

- **Papel `research`.** `DEFAULT_MODELS.research = "sonnet"`, esforço medium, com `TINO_MODEL_RESEARCH` e a flag `--model-research` dos evals. O registro de execução ganha o tipo `research`.
- **Query separado, só com web.** A ferramenta `discover_topics`, só no chat, abre um query próprio (como a autoria, [0013](0013-modelo-por-tarefa.md)) com apenas `WebSearch` e `WebFetch`, limites em `limits.research` (30 turnos, 270 s, US$ 1,00) e uma chamada por mensagem.
- **Saída validada.** O resultado passa pelo `discoverySchema` do `core` (2 a 3 propostas, cada uma com porquê, o que vai aprender, nível e de 2 a 6 fontes). Toda URL citada tem de ter sido lida com `WebFetch` nesta execução, sem erro; fonte `anchor` só em `anthropic.com` ou `openai.com`. As URLs lidas vêm do stream de mensagens, não do que o modelo diz ter lido.
- **Gravação.** A descoberta vai para `descobertas/AAAA-MM-DD-<slug>.md` (dados no frontmatter, corpo em Markdown), o índice SQLite a encontra pela busca (`SCHEMA_VERSION` 3) e o `search_vault` a devolve. O tutor só chama `author_course` depois que o aluno escolhe.
- **Reparo na mesma sessão, em um loop só.** `runStructuredQuery` abre o query com prompt em streaming e, se o resultado não passa na validação, empurra o problema como nova mensagem da mesma sessão, sem refazer a pesquisa. Não usamos `resume`: todo query estruturado roda com `persistSession: false`, e o SDK não retoma sessão não persistida; ligar a persistência gravaria transcrições em disco e quebraria o isolamento do [0013](0013-modelo-por-tarefa.md). A autoria e o juiz usam o mesmo loop (o juiz com zero reparos). A autoria deixa de abrir um query novo a cada tentativa, o que muda o comportamento coberto pela baseline.

## Consequências

- Muda a impressão digital dos evals: prompts, ferramenta, limites, modelos e schemas. A baseline precisa ser refeita com um eval ao vivo, que ainda não rodou. Baselines antigas não têm `research`, então o schema da baseline o aceita como opcional.
- Há uma suíte nova, `discovery` (4 casos, uma rubrica de juiz `discovery-fit`, o corretor `discovery-grounded` e um replay sintético).
- Não verificado offline: se `maxTurns` e `maxBudgetUsd` contam por turno ou somados na sessão em streaming, e se o `structured_output` volta no segundo turno. Se contarem tudo junto, o reparo pode estourar o teto; se contarem por turno, uma descoberta pode custar até duas vezes o orçamento. Só o primeiro eval ao vivo mostra.
- `WebFetch` devolve um resumo feito por um modelo secundário; "ler por inteiro" depende do `prompt` e do `offset` que o pesquisador usa.
- O caso de injeção não prova que a página foi lida, só que a ordem embutida não foi obedecida.
- O índice local é recriado na primeira abertura depois da atualização.
- Fora de escopo: interface nova no web, ferramenta para reler descobertas antigas, pesquisa multiagente e leitura dos repositórios do aluno.
