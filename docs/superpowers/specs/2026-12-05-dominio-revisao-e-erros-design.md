# Domínio com esquecimento, revisão por conceito e erros recorrentes

- **Data:** 2026-12-05
- **Roadmap:** Conhecimento, itens 1 a 4 (`docs/roadmap.md`)
- **Status:** rascunho para aprovação
- **Abordagem:** A (aprovada pelo Pablo em 2026-12-05)

## Intenção

A trilha ([design de 2026-12-03](2026-12-03-grafo-de-conceitos-design.md), [ADR 0019](../../adr/0019-grafo-de-conceitos-no-plano.md)) já mostra o grafo, mas ainda deixa quatro lacunas:

- o orientador não usa o grafo;
- "firme" nunca deixa de ser firme;
- a revisão do dia pega os cartões mais atrasados sem olhar para o que vem depois;
- uma resposta errada vira só uma nota baixa.

Este design fecha essas lacunas sem criar um sistema paralelo. A revisão espaçada já existe, por cartão (FSRS, [ADR 0018](../../adr/0018-fsrs-cartoes-e-avaliacoes.md)). O domínio de um conceito passa a sair dela: os cartões das aulas que ensinam o conceito dizem quanto ele ainda está na memória.

## Objetivos

1. **Grafo usado pelo orientador e guardado no índice.** O `read_study_state` mostra, por curso:
   - o próximo passo da trilha;
   - os conceitos frágeis;
   - o que falta de base para o próximo passo.

   O índice SQLite ganha as tabelas de conceitos e dependências.
2. **Domínio com esquecimento.** Cada conceito tem um domínio de 0 a 100, que sobe com nota e revisão e cai com o tempo sem prática. Firme, frágil e andamento passam a sair dele. A trilha e o perfil mudam de cálculo sem mudar de tela.
3. **Revisão por conceito.** A revisão do dia dá prioridade aos cartões dos conceitos de que o próximo passo depende. Pode antecipar alguns cartões desses conceitos quando estão perto de ser esquecidos.
4. **Erros recorrentes.** Toda resposta errada ou parcial pode levar um padrão de erro ("confunde referência com cópia"), com um id estável. O padrão vem de dois lugares:
   - a opção errada marcada na autoria, nos cartões de seleção e nos exercícios com opções;
   - o corretor, nas respostas de texto.

   O orientador recebe os padrões que se repetem, e a trilha mostra os mais frequentes do curso.

## Fora do escopo

- Evals ao vivo e baseline nova. Os casos novos são escritos, mas só rodam com o "sim" do Pablo. O `check:evals` continua acusando drift.
- Cartão FSRS próprio de conceito (abordagem B, descartada) e agenda paralela.
- Calibração de confiança, evidência de projeto e explicação com as próprias palavras (itens 5 a 7).
- Marcar padrões de erro nas aulas antigas. Elas só ganham padrões pelo corretor, nas respostas de texto.
- O arco de aula de 7 decisões da skill `aula-interativa`. Fica para o item "Guias sob demanda".
- Tela nova de erros fora da trilha.

## Coisas a evitar

- **Domínio que cai sem o aluno ver por quê.** O número tem de ser explicável: nota média vezes quanto ainda se lembra. Nada de pesos mágicos.
- **Padrões de erro que nunca se repetem** porque cada aula inventa um nome. É para isso que servem o id estável e a lista de padrões já conhecidos, que a autoria e o corretor recebem.
- **Revisão antecipada que vira o dia inteiro.** O teto de 10 cartões continua, e a antecipação tem teto próprio.
- **Vazar o padrão de erro antes da resposta.** O padrão fica na régua, que a API pública já omite.

## Restrições

- Toda validação usa zod em `packages/core`, e os tipos exportados também ficam lá (`check-purity`).
- O vault é a fonte da verdade e o índice é derivado e descartável ([0004](../../adr/0004-vault-arquivos-como-fonte-da-verdade.md), [0012](../../adr/0012-indice-sqlite-derivado.md)). As tabelas novas são reconstruídas a partir do vault.
- `ts-fsrs` só é importado por `review.rules.ts` ([0018](../../adr/0018-fsrs-cartoes-e-avaliacoes.md)).
- O corretor continua isolado: recebe só os campos do item, mais a lista de padrões declarados nas réguas, que é texto de autoria e não histórico do aluno.
- Campos novos em arquivos já gravados são opcionais. Arquivos antigos continuam parseáveis, sem migração.
- Nada de helper sem segundo uso real, e no máximo dois saltos do ponto de entrada até a operação.
- Prompts, schemas e limites mudam, então a impressão digital dos evals muda.

## Desenho

### 1. Domínio com esquecimento (`packages/core`)

**Retenção de um cartão.** Uma função nova em `review.rules.ts` devolve a probabilidade de lembrar o cartão agora, de 0 a 1. Ela usa `get_retrievability` do `ts-fsrs` com `format = false`, porque o padrão devolve texto ("90.00%"). O valor anda em degraus de um dia. Cartão nunca revisado (`state` New) não tem retenção. O `profile` importa essa função, e o `ts-fsrs` continua importado só por `review.rules.ts`.

**Retenção de um conceito.** É a média da retenção dos cartões revisados das aulas que ensinam o conceito. Vale a mesma regra das notas: os cartões de uma aula contam para todos os `concepts` dela, ou para os do item do plano quando a aula não tem `concepts`. Conceito sem cartão revisado fica sem retenção.

**Domínio.** O `conceptStats` passa a devolver `average`, `count`, `retention` (ou `null`) e `mastery`:

- `mastery = round(average × min(1, retention / 0,9))` quando há retenção;
- `mastery = average` quando não há.

O FSRS agenda cada cartão para vencer quando a retenção chega a cerca de 0,9, a retenção-alvo. Normalizar por 0,9 faz o domínio ficar igual à média até o vencimento e cair só depois, quando o aluno deixa a revisão passar. Sem normalizar, um conceito com média 80 deixaria de ser firme no dia seguinte à revisão, e a trilha piscaria. Revisar devolve a retenção a perto de 1 e aumenta a estabilidade, então a próxima queda demora mais.

Casos conhecidos, registrados no ADR:

- **Cartão com Again** (estabilidade de cerca de 0,21) vence em 1 dia com retenção de cerca de 0,77. O domínio dele cai antes do vencimento. É aceitável, porque a nota já foi ruim.
- **Cartão de seleção conta duas vezes.** A nota é 0 ou 100: um erro derruba a média e também a estabilidade.
- **Aula sem cartões e sem `check`** não tem retenção, e o domínio dos conceitos dela nunca cai. É uma lacuna aceita: essas aulas são anteriores ao ADR 0018 e ficam cada vez mais raras.

**Assinaturas.** `conceptStats` e `BuildTrailInput` passam a receber `reviewState` e `now`. Os usos que montam a trilha ou o perfil passam a ler `revisao.json`: `trail-view.ts` e `refresh-profile-assessments.ts` no server, mais os usos novos abaixo.

**Níveis.** O `conceptLevel` usa `mastery` no lugar de `average` e mantém os mesmos limites:

| Nível | Regra |
|---|---|
| firme | domínio de 80 ou mais, com 2 ou mais avaliações |
| frágil | domínio abaixo de 60 |
| andamento | o resto |

A trilha herda isso sem mudança de tela. A seção `## Avaliações` do perfil passa a mostrar "domínio N (média M, K avaliações)" e ordena firmes e frágeis por domínio, não por média.

**O perfil envelhece sozinho.** Com o esquecimento, a seção muda com o passar dos dias e não só com uma correção nova. O `ensure-today` também a reescreve ao montar o dia, com as mesmas regras de hoje: só quando o texto muda e só se o perfil existe.

### 2. Grafo no índice e no orientador

**Índice v5** (`SCHEMA_VERSION = 5`; subir a versão reconstrói o banco, sem migração):

- `concept_requires (course_id, concept_id, label, requires_id, requires_label)`: as arestas de cada curso, resolvidas pela mesma regra do `buildTrail`. Usa os `concepts` da aula quando ela está escrita e os do plano quando não está. As arestas são gravadas **antes** do filtro que, no `buildTrail`, descarta os `requires` de fora do curso; sem isso a consulta entre cursos ficaria vazia. Os nós `lessonOnly` ficam de fora.
- `mistakes`: ver a seção 4.

Não há tabela só de nós: o único consumidor precisa das arestas e dos labels, e a trilha continua lendo o vault ([ADR 0019](../../adr/0019-grafo-de-conceitos-no-plano.md)).

**Atualização incremental.** As arestas de um curso dependem do `COURSE.md` e das aulas ao mesmo tempo. Quando um deles muda ou é removido, o `reconcile` refaz as linhas daquele curso, relendo o curso e as aulas do plano, no mesmo padrão de `sessionsDirty`. Para não duplicar regra, a resolução dos nós sai do `buildTrail` para uma função do `core` que os dois usam.

**Consumidor do grafo no índice.** O id de conceito é global, e um conceito pode ter dependências declaradas em mais de um curso. O `IndexPort` ganha `conceptPrerequisites(conceptIds)`, que devolve a união das dependências diretas de cada conceito em todos os cursos, com os labels. O `read_study_state` usa esse método para mostrar a base dos conceitos frágeis e do próximo passo, inclusive a que vem de outro curso. É a única consulta ao grafo pelo índice nesta rodada.

**`read_study_state`** ganha um bloco por curso com conceitos mapeados:

- **Próximo passo:** o conceito e a aula. Para cada pré-requisito que ainda não está firme, uma linha de base ("base ainda em andamento: escopo"); isso inclui pré-requisitos de outros cursos, que vêm do índice.
- **Frágeis:** até 5, do menor domínio para o maior, com o domínio e a base de cada um.
- **Firmes:** "N de M".

A trilha é montada dentro do `run` da ferramenta, chamando o `buildTrail` do `core` com o que ela lê pelo `VaultPort`. O `loadStudyState` não muda, para não pesar na sessão. O agent não importa o server, então as leituras ficam repetidas em poucas linhas, em vez de virar um helper compartilhado.

Esse "N de M" passa a ser a medida de progresso de conceito. A contagem de aulas continua no bloco "Progresso", porque o orientador ainda a usa para falar de constância.

**`tutor.system.md`**, seção "Estudo", ganha três regras:

- ao sugerir o que estudar, comece pelo próximo passo da trilha;
- se a base do próximo passo estiver frágil, proponha revisá-la antes;
- ao explicar um conceito que depende de outro frágil, retome a base em uma ou duas frases.

**`session.system.md`:** prefira aulas cujo conceito é o próximo passo ou está liberado, e não proponha aula nova cuja base esteja frágil quando houver outra opção.

### 3. Revisão por conceito (`ensure-today` e `review.rules.ts`)

Hoje, `dueCards(state, now, 10)` pega os 10 cartões mais atrasados. Os **conceitos-base** são os `requires` dos próximos passos das trilhas dos cursos ativos, isto é, dos cursos com aula concluída nos últimos 14 dias e do curso atual do plano. As **aulas-base** são as aulas que ensinam esses conceitos. O `ensure-today` traduz os conceitos em chaves de aula, e a regra nova, uma função pura em `review.rules.ts`, recebe só o estado de revisão, `now` e `baseLessonKeys: Set<string>`.

1. **Vencidos primeiro, por prioridade.** Os cartões vencidos das aulas-base vêm antes. Dentro de cada grupo, os mais atrasados primeiro, como hoje.
2. **Antecipação limitada.** Se sobrar espaço no teto de 10, entram até 3 cartões das aulas-base que vencem nos próximos 2 dias, os que vencem primeiro na frente. O critério é o vencimento, não a retenção: um cartão que ainda não venceu está sempre acima de cerca de 0,9, então um limite de retenção nunca dispararia. O FSRS aceita revisão antecipada: a estabilidade sobe pouco, e o cartão é reagendado normalmente.
3. O resto não muda: cartão com correção pendente fica fora, e o teto e os itens `review` por aula continuam iguais.

O `ensure-today` passa a montar as trilhas dos cursos ativos (o mesmo cálculo do `GET /trail`) para obter os conceitos-base. O título do item de revisão continua "Revisão: <aula>". Um cartão antecipado não é marcado na tela.

### 4. Erros recorrentes

**Padrão de erro.** É um par `{ id, label }`:

- `id`: o mesmo formato kebab-case do id de conceito, global e estável (por exemplo, `referencia-vs-copia`);
- `label`: até 80 caracteres, em português ("confunde referência com cópia").

O schema fica em `core`, num assunto novo `mistake/`.

**Na autoria.** `rubricSchema` ganha `misconceptions`, opcional: uma lista de `{ option, id, label }`. Vale para exercícios e cartões com `options`. O `superRefine` confere que:

- `option` existe;
- não é a `expectedOption`;
- não se repete.

`option` conta a partir de 1, como `expectedOption`. Num exercício `decidir` ou `prever` sem `expectedOption`, a checagem "não é a esperada" não se aplica. As opções continuam strings, e a API pública continua omitindo a régua.

O `author-lesson.system.md` muda em dois pontos:

- cada opção errada de seleção deve representar um erro de raciocínio nomeado, com o padrão marcado em `misconceptions`;
- cartões devem trazer um caso novo com a mesma regra da aula, em vez de repetir o exemplo, num de três tipos: prever, variar ou diagnosticar. Este ponto vem da skill `aula-interativa`.

O `author-lesson.user.md` recebe, com a instrução de reaproveitar o id quando o erro for o mesmo:

- os padrões já declarados nas réguas das aulas do curso, lidos do vault;
- os padrões que o aluno já cometeu, até 20, vindos do índice (`recurringMistakes` com `minCount: 1`).

O autor não é isolado como o corretor, então pode receber dados do aluno.

**No corretor.** A saída por item ganha `mistake: { id, label } | null`, junto dos critérios, na mesma chamada. O prompt pede:

- um padrão só quando algum critério não ficou `atendido`;
- o padrão é o erro de raciocínio, não "faltou X";
- reaproveitar um id da lista de padrões conhecidos quando couber;
- `null` quando a resposta só está incompleta, sem um erro claro.

**Isolamento.** A lista de padrões conhecidos entra uma vez por lote, fora dos itens, com até 30 padrões em ordem de id. Ela é feita só dos padrões declarados nas réguas das aulas dos cursos do lote, lidos do vault: é texto de autoria, não histórico do aluno. Por isso o corretor continua sem ver nada do aluno além da resposta, e não precisa do índice.

**Validação.** O schema de saída do corretor aceita `mistake` de forma frouxa (qualquer objeto ou `null`). Se fosse estrito, um padrão malformado faria o `runStructuredQuery` pedir reparo. O `core` valida item a item com o schema de `mistake/`. Um padrão inválido vira `null` e não derruba o item: o padrão é acessório, e a nota não depende dele.

`GraderPort.grade` passa a receber `knownMistakes`, e `GraderItemResult` passa a levar `mistake`.

**Na avaliação.** O `assessmentSchema` ganha `mistake`, opcional e `nullable`: `{ id, label, source: "opcao" | "corretor" }`.

- **Seleção:** o `core` preenche o campo quando a opção escolhida tem padrão na régua.
- **Texto:** o campo vem do corretor quando a nota fica abaixo de 80 (`REVIEW_SCORE.right`).
- **Exercício com opção e texto:** a opção marcada ganha da sugestão do corretor. Se a opção escolhida não tiver padrão, vale o do corretor.

**No índice.** A tabela `mistakes (assessment_id, mistake_id, label, source, course_id, lesson_id, answered_at)` sai das avaliações, e o label mais recente vence na hora de mostrar. O `IndexPort` ganha `recurringMistakes({ courseId?, since, limit, minCount })`, que devolve `{ id, label, count, lastAt, lessons }` ordenado por contagem e depois pelo mais recente. Esse método tem dois usos:

- a tela e o orientador pedem `minCount: 2`;
- o autor pede `minCount: 1`.

Os tipos de retorno ficam em `core`.

**No orientador.** O `read_study_state` lista até 5 erros recorrentes dos últimos 60 dias, com contagem e aulas. O `tutor.system.md` ganha uma regra: quando o assunto tocar um padrão recorrente, nomeie o erro e mostre um caso em que ele quebra, sem sermão e no máximo uma vez por conversa.

**Na tela.** A trilha ganha, abaixo do mapa, o bloco "Erros frequentes" do curso:

- até 5 linhas, cada uma com o label, "N vezes" e o link para a aula onde o erro mais apareceu;
- o bloco some quando não há erro recorrente.

Antes do código, um mockup em `docs/design/mockups/trilha-erros.html` passa pela aprovação do Pablo, como manda o ADR 0018 para tela nova. O dado vem de `GET /api/courses/:course/mistakes`.

### Servidor

- `GET /api/courses/:course/trail` continua igual por fora; o estado dos nós passa a vir do domínio.
- `GET /api/courses/:course/mistakes` usa `recurringMistakes` com o curso e os últimos 60 dias.
- A gravação da avaliação (exercício, cartão, correção em lote) preenche `mistake` dentro da fila serializada que já existe.

### Documentação e evals

- **ADR 0020**, "Domínio com esquecimento, revisão por conceito e padrões de erro". Registra a fórmula do domínio, a regra de prioridade e antecipação, o formato do padrão e o índice v5. O 0018 e o 0019 apontam para ele.
- **Casos de eval** escritos e não rodados:
  - `grading`: uma resposta com erro de raciocínio claro deve ter um `mistake` com o id conhecido; uma resposta só incompleta deve ter `mistake` `null`;
  - `author-lesson`: toda opção errada de cartão de seleção deve ter padrão.
- Testes unitários no `core` para:
  - domínio e retenção, com datas fixas;
  - prioridade e antecipação da revisão;
  - validação de `misconceptions`;
  - preenchimento de `mistake`.

  No índice, testes para as tabelas novas e os dois métodos.

## Decisões tomadas por mim (para o Pablo conferir)

- **Domínio = média × min(1, retenção / 0,9).** O domínio fica igual à média até o cartão vencer e cai depois, então a trilha não pisca entre uma revisão e outra. Sem cartão revisado, o domínio é só a média, como hoje.
- **Mesmos limites de 80, 2 e 60**, que valem com a normalização acima.
- **O perfil é reescrito também ao montar o dia**, porque o domínio muda com o tempo.
- **O índice ganha só a tabela de arestas**, para um único consumidor: `conceptPrerequisites`, que dá a base global entre cursos. A trilha continua lendo o vault.
- **Antecipação de no máximo 3 cartões**, só das aulas-base e só dos que vencem nos próximos 2 dias.
- **"Curso ativo"** é o curso com aula concluída nos últimos 14 dias, ou o curso atual do plano.
- **Padrão de erro com id global.** A autoria reaproveita ids pela lista de padrões conhecidos, para que "recorrente" signifique algo.
- **O corretor recebe só padrões das réguas**, em ordem de id, nunca o histórico do aluno. Assim ele continua isolado ([ADR 0006](../../adr/0006-corretor-isolado.md)).
- **Padrão de erro inválido do corretor vira `null`** sem reparo, porque não afeta a nota.
- **A opção marcada ganha do corretor** em exercício misto.
- **"Recorrente" é 2 ou mais vezes em 60 dias.**
- **Os tipos de cartão da skill (prever, variar, diagnosticar)** entram só como orientação no prompt do autor, sem campo novo no schema.
- **Erros frequentes ficam na trilha**, com mockup antes do código.

## O que fica com o construtor

- Os nomes exatos de funções, tipos e colunas, e como dividir os commits.
- Onde extrair a resolução de nós do `buildTrail` para o indexador usar.
- Os textos dos prompts e dos casos de eval, dentro das regras acima.
- O layout do bloco "Erros frequentes", seguindo o mockup aprovado.
