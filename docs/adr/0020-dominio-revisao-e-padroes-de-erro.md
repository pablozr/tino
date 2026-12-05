# 0020 — Domínio com esquecimento, revisão por conceito e padrões de erro

- **Status:** Aceito
- **Data:** 2026-12-05
- **Decidido por:** Pablo (design aprovado em 2026-12-05)

## Contexto

O domínio de um conceito era a média das notas, e a nota não envelhecia: um conceito firme há um mês continuava firme sem nenhuma revisão. A revisão do dia tirava os cartões mais atrasados, sem olhar o que o aluno estuda a seguir. E a avaliação guardava a nota, mas não o erro: o orientador não sabia que o aluno repete o mesmo raciocínio errado. O [design do domínio, da revisão e dos erros](../superpowers/specs/2026-12-05-dominio-revisao-e-erros-design.md) liga as três pontas. Este ADR revê o domínio e a prioridade da revisão do [0018](0018-fsrs-cartoes-e-avaliacoes.md) e o estado dos nós e o índice do grafo do [0019](0019-grafo-de-conceitos-no-plano.md).

## Decisão

- **Domínio com esquecimento.** `domínio = round(média × min(1, retenção / 0,9))`, com a média já arredondada. Sem retenção, o domínio é a média. A retenção do conceito é a média da `get_retrievability` do `ts-fsrs` sobre os cartões já revisados das aulas do conceito (`cardRetention`, em `review.rules.ts`, devolve `null` para cartão novo). Só entra na lista o conceito com ao menos uma avaliação corrigida; a retenção apenas complementa.
- **Limites sobre o domínio.** Firme: domínio de 80 ou mais e 2 ou mais avaliações. Frágil: domínio abaixo de 60. Perfil e trilha seguem usando os mesmos números, agora sobre o domínio e não sobre a média.
- **Perfil reescrito ao montar o dia.** Como a retenção muda com o tempo sem nenhuma resposta, a seção `## Avaliações` também é reescrita quando o dia é montado, e não só a cada correção.
- **Prioridade da revisão.** Entre os cartões vencidos, os das aulas da base do próximo passo da trilha vêm primeiro; depois, o mais atrasado. A base são os `requires` do próximo passo de cada curso ativo.
- **Antecipação.** Se sobra espaço no teto de 10 cartões, entram até 3 cartões da base que vencem em até 2 dias. O cartão antecipado não ganha marca.
- **Curso ativo.** Curso com aula concluída nos últimos 14 dias, mais o curso atual do plano.
- **Padrão de erro.** `{ id, label }`, com `id` global em kebab-case (até 48 caracteres) e `label` curto em português (até 80). O id é global para o mesmo erro valer em aulas e cursos diferentes.
- **`misconceptions` na régua.** A régua do exercício e a do cartão ganham `misconceptions`: para cada opção errada, `{ option, id, label }`. Só vale quando há `options`, a opção tem de existir, não pode repetir e não pode ser a correta.
- **`mistake` na avaliação.** `{ id, label, source }`, com `source` `opcao` ou `corretor`. A opção escolhida vence o corretor. O padrão do corretor só conta com nota abaixo de 80. Avaliação corrigida grava `mistake` com o objeto ou `null`; as antigas ficam sem o campo.
- **Corretor.** Cada item devolve `mistake`, o erro de raciocínio que a resposta mostra, ou `null`. O corretor recebe só os padrões declarados nas réguas (até 30, ordenados por id), nunca o histórico do aluno. Padrão malformado vira `null`, sem reparo, para um rótulo ruim não custar uma segunda chamada.
- **Índice v5.** `SCHEMA_VERSION = 5`, com duas tabelas. `concept_requires` guarda as arestas do grafo antes do filtro do curso (um `requires` pode apontar para conceito de outro curso), sem nós `lessonOnly`, reconstruída por curso alterado. `mistakes` guarda o padrão de cada avaliação corrigida e é refeita junto das avaliações.
- **`IndexPort`.** Ganha `conceptPrerequisites` (união das dependências diretas em todos os cursos) e `recurringMistakes`. Os dois devolvem vazio com o índice degradado.
- **Erro recorrente.** Dois ou mais registros do mesmo padrão em 60 dias. A API expõe `GET /api/courses/:course/mistakes`, com até 5 erros.

## Consequências

- O cartão errado (Again) derruba o domínio antes do vencimento: com média 90, cai para 70 em 2 dias. O cartão acertado (Good) quase não mexe no começo.
- O cartão de seleção pesa duas vezes: conta na média pela avaliação e na retenção pelo cartão.
- Aula sem cartões não decai: sem retenção, o domínio é a média.
- No dia do vencimento um Good já está em cerca de 0,88 de retenção, então o domínio de média 90 aparece como 88. Com média 80, isso tira o conceito de firme nesse dia.
- Muda a impressão digital dos evals (schemas, prompts do corretor e da autoria). O `check:evals` acusa drift até uma rodada ao vivo aprovada regravar a baseline; os casos novos de eval estão escritos e ainda não rodaram.
- O padrão de erro depende de a autoria marcar `misconceptions` e do corretor reaproveitar ids. Aulas antigas não têm padrões, então os erros aparecem aos poucos.
- A base de outro curso só aparece para o orientador, via `conceptPrerequisites`. A prioridade da revisão usa só a trilha do próprio curso.
- Montar o dia agora monta a trilha dos cursos ativos, dentro da fila de escrita. Com muitos cursos ativos, a montagem fica mais lenta.
- A tela de "Erros frequentes" na trilha ainda não existe; por ora só o orientador e o autor usam os erros.
- O índice local é recriado na primeira abertura depois da atualização.
