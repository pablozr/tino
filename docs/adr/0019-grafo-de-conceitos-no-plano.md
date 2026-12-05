# 0019 — Grafo de conceitos no plano do curso

- **Status:** Aceito (o estado dos nós e o índice do grafo foram revistos pelo [0020](0020-dominio-revisao-e-padroes-de-erro.md))
- **Data:** 2026-12-03
- **Decidido por:** Pablo (design aprovado em 2026-12-03)

## Contexto

Os `concepts` já existem na aula e alimentam o perfil ([0018](0018-fsrs-cartoes-e-avaliacoes.md)), mas o curso não sabe o que ensina nem em que ordem os conceitos se apoiam: o plano é uma lista de aulas. O [design do grafo de conceitos](../superpowers/specs/2026-12-03-grafo-de-conceitos-design.md) dá ao curso uma trilha em forma de mapa, com o que está firme, o que está frágil e o que vem a seguir. Este ADR registra as escolhas de estrutura e de regra; o desenho das telas fica no design.

## Decisão

- **Fonte: `concepts` no `outline` do `COURSE.md`.** Cada item do plano pode declarar seus conceitos; a aula continua guardando só os ids (`concepts` no frontmatter). Não há arquivo novo: o grafo é derivado do plano e das aulas, e `mapa.yaml` não existe.
- **Formato.** Conceito é `{ id, label, requires? }`: `id` kebab-case, `label` de 1 a 60 caracteres e até 4 `requires`. O schema do item aceita de 1 a 8 conceitos sem id repetido, porque uma aula escrita pode trazer até 8 e aulas diferentes podem repetir ids; os prompts pedem de 1 a 5. Cursos antigos, sem `concepts`, continuam válidos.
- **Sem ciclo pela ordem.** Um `requires` só pode apontar para conceito declarado antes (item anterior ou antes no mesmo item), e o id é único no curso. A conferência (`checkOutlineConcepts`) vai num `superRefine` do array `outline`, não do objeto do curso: um `superRefine` no objeto quebraria o `.pick()` que `author-schemas.ts` usa no zod 4.
- **Aula pode divergir do plano.** Os ids efetivos de uma unidade são os da aula escrita, senão os do plano. Id novo da aula ganha label derivado do id e `requires` herdado da união dos do item; id do plano que a aula removeu some da trilha, e os `requires` para ele são ignorados. Id repetido entre unidades vale na primeira. Unidade sem conceito vira um nó único (`lessonOnly`) com o título da aula, e a estatística usa o título.
- **Cinco estados, calculados no `core`.** `buildTrail` recebe curso, aulas, avaliações e aulas concluídas e chama `conceptStats` por dentro. Com estatística: **firme** (média de 80 ou mais e 2 ou mais avaliações), **frágil** (média abaixo de 60) ou **em andamento**. Sem estatística, aula concluída sem nota fica em andamento. Sem nada, **liberado** se todo `requires` está "de pé" (firme ou em andamento) e **trancado** se não, e ciclo conta como trancado. O próximo passo é o primeiro liberado na ordem do plano; sem liberado, o primeiro em andamento; senão nenhum. As constantes de limite saem de `profile-assessments.rules.ts`, para o perfil e a trilha usarem os mesmos números.
- **Domínio global, mapa por curso.** A nota de um conceito conta em todos os cursos, e um conceito firme em outro curso aparece firme na trilha. O mapa (a estrutura) é de cada curso.
- **"Montar o mapa" para curso sem conceitos.** `TutorPort` ganha `buildConceptMap`, que devolve o curso com o plano completado sem gravar. O modelo devolve só os itens sem `concepts`, e o `core` confere ordem e ids, exige os conceitos que as aulas escritas já têm (`mustInclude`) e preserva itens que já tinham `concepts`. A rota `POST /api/courses/:course/trail/build` roda o modelo (de 1 a 8 minutos) fora da fila de escrita; dentro do `serialize` só relê o curso, confere e grava, como `authorLesson`. Se o plano mudou no meio, responde 409; build já em andamento para o mesmo curso também. Falha do agente vira `HttpError(502, "upstream_failed")`, código novo do `apiErrorBodySchema`. A requisição abortada cancela o modelo.
- **Trilha pela API.** `GET /api/courses/:course/trail` devolve a trilha e o `GET /api/today` ganha `andamento.trail` com o próximo passo do curso atual, quando há mapa. A visão geral não carrega `concepts` (`listCourses` omite), então a trilha lê o curso e cada aula do plano pelo `vault`.
- **Índice SQLite adiado.** Nenhuma tabela nova: a trilha lê os arquivos, e o `IndexPort` ([0012](0012-indice-sqlite-derivado.md)) segue sem consumidor para isso. `SCHEMA_VERSION` não muda.

## Consequências

- Muda a impressão digital dos evals (prompts de autoria, schemas e o modo `map`), então `check:evals` acusa drift até uma rodada ao vivo aprovada regravar a baseline.
- O clique num nó frágil só abre a revisão quando a sessão do dia tem o item `review` da aula com cartão pendente; do contrário abre a aula (ou o estudo, se ainda não foi escrita). A tela de revisão só abre pela sessão de hoje.
- Quem monta o mapa paga uma chamada de autor (de 30 segundos a 2 minutos na prática) e pode receber 409 se editar o plano durante a espera.
- O grafo vive no plano: editar o `COURSE.md` à mão pode quebrar a regra de ordem, e o `parseCourseMarkdown` recusa o arquivo.
- A qualidade do mapa depende do autor: dependências demais viram uma fila linear sem bifurcação, e o prompt pede só as mínimas reais.
- Os limites de firme e frágil são os do perfil; mudar um muda o outro.

## Alternativas descartadas

- **`mapa.yaml` por curso.** Um segundo arquivo para manter em sincronia com o plano e as aulas, com mais um formato a validar, sem ganho: o `outline` já é a ordem do curso.
- **Derivar o grafo dos pré-requisitos das aulas.** Aula não declara dependências e o modelo teria de inferi-las a cada leitura, sem ordem estável nem validação; o resultado mudaria entre aberturas.
- **Rodar o modelo dentro da fila de escrita.** Seguraria envio de exercício e resposta de cartão por até 8 minutos.
