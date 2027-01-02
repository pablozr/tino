# 0026 — Consulta compartilhada ao grafo de conceitos e ao domínio

- **Status:** Proposto
- **Data:** 2026-12-11

## Contexto

Os itens 1 a 4 de [Conhecimento no roadmap](../roadmap.md#conhecimento) já têm implementação. O [ADR 0019](0019-grafo-de-conceitos-no-plano.md) define o grafo por curso e o [ADR 0020](0020-dominio-revisao-e-padroes-de-erro.md) define domínio, revisão e erros. O SQLite guarda as dependências e os erros, mas a trilha, o perfil e o orientador ainda precisam montar a relação entre aulas e conceitos a partir dos arquivos. A proposta é indexar essa relação para tornar a leitura mais barata, com as mesmas regras de estudo. A adoção depende de medir ganho e demonstrar equivalência.

## Proposta

Manter o cofre como fonte da verdade conforme os [ADRs 0004](0004-vault-arquivos-como-fonte-da-verdade.md) e [0012](0012-indice-sqlite-derivado.md). O `index` preenche o SQLite pela `VaultPort` e serve a estrutura pela `IndexPort`. O `core` calcula os estados da trilha, o domínio e a seleção de cartões. Gravações continuam pelo servidor e pelas portas do cofre.

### Tabelas SQLite

| Tabela | Colunas e chaves | Fonte e uso |
| --- | --- | --- |
| `lesson_concepts` (proposta) | `course_id TEXT`, `lesson_id TEXT`, `position INTEGER`, `concept_id TEXT`, `label TEXT`. Chave `(course_id, lesson_id, concept_id)`, referência ao item de `outline_items`, índice por `concept_id`. Campos obrigatórios. | Uma linha por conceito efetivo do item. Usa os IDs da aula escrita quando declarados e os do plano nos demais casos. Preserva a ordem dentro da aula e as ocorrências do conceito em aulas diferentes. |
| `outline_items` | `course_id TEXT`, `position INTEGER`, `lesson_id TEXT`, `title TEXT`, `minutes INTEGER`. Chave `(course_id, lesson_id)`. | Ordem dos itens em `COURSE.md`, inclusive sem aula escrita ou sem conceito. A tabela `lessons` indica se há aula escrita. |
| `concept_requires` | `course_id TEXT`, `concept_id TEXT`, `label TEXT`, `requires_id TEXT`, `requires_label TEXT`. Chave `(course_id, concept_id, requires_id)`. | Dependências diretas resolvidas do plano e das aulas, antes do filtro por curso. Uma dependência pode apontar para fora do curso. |
| `completions` | `course_id TEXT`, `lesson_id TEXT`, `completed_at TEXT`. Chave `(course_id, lesson_id)`. | Projeção de `progresso.json`. Informa conclusão e atividade recente. |
| `assessments` | `id TEXT` (chave), `course_id TEXT`, `lesson_id TEXT`, `card_id TEXT`, `status TEXT`, `score INTEGER`, `answered_at TEXT`. | Projeção de `avaliacoes/`. Uma avaliação corrigida com nota contribui uma vez por conceito efetivo da aula. |
| `review_cards` | `key TEXT` (chave), `course_id TEXT`, `lesson_id TEXT`, `card_id TEXT`, `kind TEXT`, `due TEXT`, `pending INTEGER`. | Projeção da agenda de `revisao.json`. O cálculo de retenção continua a ler o estado FSRS completo do cofre. |
| `mistakes` | `assessment_id TEXT` (chave), `mistake_id TEXT`, `label TEXT`, `source TEXT`, `course_id TEXT`, `lesson_id TEXT`, `answered_at TEXT`. | Uma ocorrência por avaliação corrigida com erro identificado. A opção escolhida tem prioridade sobre o rótulo do corretor, conforme o ADR 0020. |

Atualizar os conceitos de um curso e suas arestas na mesma transação quando o plano ou as aulas mudarem. O `core` resolve um nó por ID na trilha do curso e preserva todas as associações válidas entre aulas e conceitos para contar evidências. Itens sem conceito mantêm o nó de aula e o tratamento legado pelo título. A projeção também precisa carregar os metadados do plano usados pela trilha, como a cobertura do mapa, ou manter a leitura desse dado no cofre durante o piloto.

```mermaid
flowchart LR
    A["Plano, aulas, progresso, avaliações e revisão"] --> B["Índice SQLite reconstruível"]
    B --> C["Core: trilha, domínio e seleção de revisão"]
    A -->|"Estado FSRS e leitura de reserva"| C
    C --> D["Orientador: próximo passo, base e erros recorrentes"]
    C --> E["Sessão do dia: cartões prioritários e aula"]
```

### Domínio e consulta pelo orientador

- Calcular o domínio ao consultar, com a mesma data de referência no perfil e na trilha. Continua global pelo ID do conceito. A média das notas corrigidas cai na proporção da retenção estimada dos cartões já revisados abaixo de 0,9, conforme o ADR 0020. Firme exige domínio de pelo menos 80 e duas avaliações. Abaixo de 60 é frágil. Conclusão sem nota indica andamento, e conceito sem evidência continua sem nota.
- Usar a estrutura lida pela `IndexPort` em `read_study_state` para montar a trilha e explicar o próximo passo. O orientador recebe a quantidade de conceitos firmes e o total, a base ainda frágil ou sem avaliação e os erros recorrentes com contagem e referências de aula. Erro recorrente continua sendo duas ou mais ocorrências do mesmo ID em 60 dias, com até cinco padrões. Rótulos são dados do cofre. Sem índice disponível, a leitura dos arquivos mantém o progresso e a trilha, e o orientador indica que a consulta a erros e dependências entre cursos está indisponível.
- Manter a decisão de desbloqueio dentro da trilha do próprio curso. As dependências de outros cursos continuam aparecendo como informação para o orientador.

### Sessão do dia

Na montagem de um novo dia, usar a mesma trilha para encontrar os pré-requisitos diretos do próximo passo nos cursos ativos. Curso ativo inclui o curso atual do plano e cursos com aula concluída nos últimos 14 dias. Entre cartões vencidos, os da base vêm primeiro, depois os demais por atraso. Se houver espaço no teto de dez cartões, antecipar até três da base que vencem nos próximos dois dias. Cartões pendentes de correção ficam fora. A revisão vem antes da aula e a montagem tem a mesma ordem mesmo sem o orientador. Sessões já gravadas continuam legíveis e conservam os itens que o aluno recebeu.

### Progresso existente e ativação

1. Reconstruir a projeção numa versão nova do índice. Ler `COURSE.md`, as aulas, `progresso.json`, `avaliacoes/` e `revisao.json` pelos parsers existentes. O backfill é do índice. Os arquivos originais, as datas de conclusão, os IDs das avaliações, as datas de revisão e as pendências são preservados.
2. Comparar em cofres fictícios as duas leituras com o mesmo relógio. Cobrir plano sem mapa, aula em conflito com o plano, conceito repetido, pré-requisito entre cursos, só conclusão, avaliação antiga sem erro, cartão novo ou pendente e índice indisponível. Conferir a trilha, os valores de domínio, o resumo do orientador e a ordem dos cartões.
3. Medir leitura a frio e quente com um cofre fictício grande. Ativar o caminho indexado depois de demonstrar ganho e equivalência. Se a atualização do índice falhar ou a leitura vier incompleta, usar a leitura atual do cofre. A volta ao caminho anterior dispensa migração dos dados.

### Riscos e limites

- Mudanças de IDs podem redistribuir a evidência de aulas antigas. Reusar a resolução do `core` e testar edição de plano e aula, remoção e reconstrução do índice para evitar referências vencidas.
- O domínio muda mesmo em dias sem atividade. Guardar só os dados de entrada preserva o cálculo com o relógio da consulta. As notas por aula ainda são uma aproximação quando a aula ensina vários conceitos.
- Um índice grande custa tempo para reconstruir, e depender dele na fila de escrita pode atrasar a montagem da sessão. Medir reconciliação e montagem do dia antes de ativar. O caminho de reserva conserva as regras atuais.
- Ficam para depois os pesos por exercício ou conceito, os vínculos por cartão individual, a revisão de pré-requisitos entre cursos, equivalências entre IDs, evidências de projetos reais, novas telas e qualquer mudança no formato do cofre.
