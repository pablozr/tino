# Grafo de conceitos e trilha

- **Data:** 2026-12-03
- **Roadmap:** item 1, "Grafo de conceitos" (`docs/roadmap.md`)
- **Status:** rascunho para aprovação

## Intenção

O Pablo quer ver a própria trilha de aprendizado olhando para frente. Para isso, a trilha precisa mostrar três coisas:

- o que ele já domina;
- o que está liberado porque a base está firme;
- o que ainda está trancado esperando um pré-requisito.

Hoje o app só sabe que aulas foram concluídas. Já existe a média por conceito (`conceptStats`), mas ninguém sabe que "desvio-padrão" depende de "variância". O grafo de conceitos dá essa ligação, e a trilha é a primeira tela que a usa. Os itens 2 a 4 do roadmap (domínio com esquecimento, repetição espaçada por conceito, erros recorrentes) vão se apoiar no mesmo grafo.

## Objetivos

- O autor do curso declara, em cada item do plano, os conceitos da aula, com um nome legível e de quais conceitos cada um depende.
- O autor da aula refina os conceitos quando escreve a aula.
- Uma tela "Trilha" por curso, em forma de mapa de nós com cara de jogo (esboço B, aprovado):
  - caminho que bifurca e junta;
  - faixas de unidade;
  - nós redondos com sombra;
  - balão "Começar" no próximo passo.
- O estado de cada nó vem das avaliações que já existem: firme, frágil, em andamento, liberado ou trancado.
- Cursos antigos, sem conceitos no plano, ganham a ação "Montar o mapa", que usa o mesmo autor.
- Um cartão pequeno no Hoje com o próximo passo, levando à trilha.

## Fora do escopo

- O orientador usar o grafo para escolher a próxima aula ou explicar o que falta de base. Fica para depois. Também evita mexer em `tutor.system.md`, que tem mudanças do Pablo ainda não commitadas.
- Domínio com esquecimento (item 2). Esta versão usa as médias de hoje, e o item 2 troca só o cálculo, sem mudar a tela.
- Um mapa que junta todos os cursos. O mapa é por curso, mas o domínio do conceito é global (ver abaixo).
- Editar o mapa à mão pela interface.
- Tabelas de conceitos no índice SQLite. O roadmap fala em duas tabelas, mas esta versão não tem consumidor que precise de consulta: a trilha lê o curso e as aulas do vault, como o overview já faz. As tabelas entram quando o item 2 ou o orientador precisarem consultar. (Decisão minha, ver "Decisões tomadas por mim".)

## Coisas a evitar

- Uma tela bonita mas falsa: nó verde para conceito que o aluno não demonstrou, ou nó trancado quando a base já está firme. O estado tem de sair das avaliações, nunca do simples fato de a aula estar concluída.
- Um grafo que não bifurca nunca, com tudo dependendo de tudo da aula anterior. Esse é o motivo de o autor declarar as dependências em vez de derivá-las dos pré-requisitos das aulas.
- Copiar o visual do Duolingo. A referência é o padrão (nós grossos, zigue-zague, faixas, balão), mas com a paleta, os ícones e os rótulos do Tino.

## Restrições

- Toda validação usa schemas zod em `packages/core` (CLAUDE.md). Tipos exportados também só existem em `packages/core` (`check-purity`).
- O vault é a fonte da verdade (ADR 0004). O índice é derivado e descartável (ADR 0012).
- Arquivos agrupados por assunto dentro de cada pacote.
- Nada de helper sem segundo uso real. No máximo dois saltos do ponto de entrada até a operação.
- Os prompts do autor mudam, então o `check:evals` vai acusar drift. Rodar evals ao vivo exige o "sim" do Pablo a cada vez. `eval:fingerprint --accept` também só com decisão explícita dele.
- Não tocar em `tutor.system.md`, `honesty-steady.case.yaml`, `baselines/full.json` (mudanças dele) nem em `dados/`.
- Sem emojis na interface; só ícones SVG.

## Abordagens consideradas

1. **Conceitos dentro do plano do curso** (escolhida). Cada item do `outline` ganha `concepts: [{ id, label, requires }]`.
   - A favor: um arquivo só, escrito pelo mesmo autor que já monta o plano.
   - Contra: o frontmatter do curso fica mais longo, e "montar o mapa" reescreve o arquivo do curso.
2. **Arquivo próprio por curso** (`mapa.yaml`).
   - A favor: o plano fica enxuto e montar o mapa não encosta no curso.
   - Contra: duas fontes que precisam concordar, com unidades órfãs quando uma aula sai do plano.
   - Descartada pelo risco de divergência.
3. **Derivar dos pré-requisitos das aulas** (como previa o ADR 0012). Não muda o prompt, mas o mapa quase não bifurca, e é isso que a tela escolhida mostra. Descartada como fonte, sem fallback.

O Pablo escolheu a 1.

## O que foi decidido com o Pablo

- O autor declara os conceitos e as dependências no plano. O autor da aula refina. (opção A)
- Mapa de nós em caminho que bifurca e junta (esboço B), com estas convenções visuais:

  | Estado | Nó |
  |---|---|
  | firme | verde com visto |
  | frágil | amarelo com seta circular e rótulo "revisar" |
  | próximo passo | laranja com play, anel e balão "Começar" |
  | liberado | contorno laranja com ícone de livro |
  | trancado | cinza com cadeado |

  Rótulo do conceito embaixo de cada nó. Arestas sólidas em verde (saindo de firme), laranja (chegando a liberado) e pontilhadas (chegando a trancado).
- Unidade = aula do plano. Cada faixa é uma aula, e os nós dela são os conceitos que a aula ensina.
- "Domina" vem do cálculo atual (`conceptStats`). O item 2 refina depois.
- Mapa por curso, com id de conceito global: conceito firmado em outro curso já aparece firme.
- O clique no nó depende do estado:
  - liberado ou próximo passo: abre a aula que ensina aquele conceito;
  - frágil: abre a revisão dessa aula;
  - trancado: mostra "precisa de: X, Y".
- A trilha é uma tela do curso, com acesso a partir do estudo do curso, e um cartão no Hoje com o próximo passo.
- Curso sem conceitos no plano mostra "Montar o mapa", que chama o mesmo autor.

Esboços: `.superpowers/brainstorm/89-1796322530/content/trilha-mapa-v3.html` (fora do git).

## Desenho

### Dados (`packages/core`)

- **`outlineItemSchema`** ganha `concepts` (opcional, de 1 a 5 itens):
  - `id`: `conceptIdSchema`;
  - `label`: texto de 1 a 60 caracteres, com acentos ("desvio-padrão");
  - `requires`: lista de `conceptIdSchema`, de 0 a 4 itens, opcional.

  Os ids não podem se repetir dentro do curso.
- **Validação no nível do curso** (`superRefine` no `courseFrontmatterSchema`): cada `requires` aponta para um conceito declarado num item anterior, ou antes no mesmo item. Isso garante que o grafo não tem ciclo, só pela ordem.
- **A aula continua com `concepts: conceptId[]`** (sem mudar o schema da aula). Quando a aula está escrita, os nós da unidade são os `concepts` da aula:
  - o `label` e o `requires` vêm do plano quando o id coincide;
  - um id novo, que só a aula declarou, recebe como `label` o id com hífens trocados por espaço, e como `requires` a união dos `requires` dos conceitos do item no plano;
  - conceito do plano que a aula removeu some da unidade;
  - `requires` que aponte para um conceito removido é ignorado.
- **Regra pura `buildTrail`**, em `packages/core/src/trail/trail.rules.ts`. Recebe o curso, as aulas escritas, as estatísticas por conceito e as aulas concluídas, e devolve a trilha: unidades em ordem; nós com id, label, estado, aula e `requires`; o id do próximo passo.

  **Estado de cada nó**, nesta ordem:

  | Estado | Regra |
  |---|---|
  | `firme` | média de 80 ou mais com 2 ou mais avaliações (mesmo limite do perfil) |
  | `fragil` | média abaixo de 60 |
  | `andamento` | tem avaliação, mas não é firme nem frágil |
  | `liberado` | sem avaliação, e todo `requires` está "de pé" |
  | `trancado` | sem avaliação, e algum `requires` não está de pé |

  Um `requires` está **de pé** quando é `firme` ou `andamento`, isto é, estudado e não frágil. Conceito sem `requires` nasce liberado.

  Casos de borda:
  - **Aula concluída sem nota.** Pode acontecer: o aluno conclui sem enviar o exercício, ou a avaliação ainda está pendente. Os conceitos dessa aula que não têm avaliação contam como `andamento`. Assim os dependentes não travam para sempre, e o verde continua exigindo nota.
  - **Aula escrita sem `concepts`.** O `conceptStats` guarda a nota dela pelo título, e esse título nunca casaria com os ids do plano. Por isso o `buildTrail` chama o `conceptStats` com essas aulas completadas pelos `concepts` do item no plano, e a nota da aula vale para os conceitos da unidade. O perfil continua como está.
  - **Id repetido entre unidades** (o autor da aula repetiu um conceito de outra unidade). Vale a primeira ocorrência na ordem do plano, e a repetição sai da unidade seguinte. Unidade que fica sem nós vira a faixa com um nó só, com o título da aula.
  - **Aula escrita fora do plano** fica fora da trilha. A trilha segue o `outline`.
  - Os limites (80, 2, 60) saem de constantes exportadas pelo `profile-assessments.rules.ts`, em vez de duplicados.
  - `andamento` aparece como liberado com anel de progresso parcial.

  **Próximo passo:** o primeiro nó `liberado` na ordem do plano. Se não houver nenhum, o primeiro `andamento`. Nós frágeis não viram próximo passo; o amarelo já chama para a revisão.
- **`trailSchema`** em core, para a resposta da API, e os tipos que a acompanham.

### Agente (`packages/agent`)

- **`author-course.system.md`**: cada item do outline traz `concepts`, de 1 a 5, com `id` em kebab-case, `label` em português e `requires` apontando só para conceitos anteriores. As dependências devem ser as mínimas reais, não "tudo da aula anterior".
- **`author-lesson`**: o prompt do usuário recebe os conceitos do item no plano. O sistema pede para manter esses ids quando a aula os ensina de fato, e para só acrescentar ou retirar quando a aula se afastar do plano.
- **"Montar o mapa"**: um par de prompts novo (`author-map.system.md`/`.user.md`), papel `author`, chamado por `runStructuredQuery` como o `authorCourse`.
  - Entra: o plano atual (ids e títulos) e os `concepts` das aulas já escritas.
  - Sai: os `concepts` de cada item.
  - O `core` confere que os ids e os títulos do plano não mudaram e aplica o `superRefine` do curso. Depois o vault regrava só o frontmatter do curso.
  - Quando a aula escrita já tem `concepts`, o mapa usa esses ids nessa unidade.
  - Em curso parcial, os itens que já têm `concepts` ficam como estão: o prompt os recebe como fixos, e o `core` confere que voltaram iguais. Os `requires` dos itens novos podem apontar para qualquer conceito anterior, inclusive os que já existiam.
  - O mapa não grava nada nas aulas. Aula sem `concepts` usa os do plano, pela regra do `buildTrail`.

### Servidor (`packages/server`)

- `GET /api/courses/:course/trail` devolve a trilha, calculada lendo curso, aulas, avaliações e progresso, como o overview faz.
- `POST /api/courses/:course/trail/build` roda o "Montar o mapa":
  - passa pela fila de escrita serializada que já existe;
  - recusa se o curso já tiver conceitos em todos os itens;
  - erro do agente vira erro da rota, no estilo do pacote.
- O Hoje recebe o próximo passo de um curso. Fica com o construtor decidir se o dado entra na resposta atual do Hoje ou se a web consulta a trilha, com uma condição: no máximo uma chamada a mais ao abrir o Hoje.

### Web (`apps/web`)

- Rota nova `#/trilha/:courseId` (`screen: "trail"`). Um link "Trilha" no cabeçalho do plano lateral do estudo (`StudyAside`) leva a ela.
- **Tela:** coluna central de até cerca de 480 px, com um SVG desenhado à mão, sem biblioteca de grafo.
  - Dentro de cada unidade, os nós ficam em linhas pela profundidade local (até 3 por linha) e alternam em zigue-zague quando a linha tem um nó só.
  - As arestas são curvas cúbicas. As que cruzam unidades passam por baixo da faixa.
  - Os rótulos têm contorno da cor do fundo para não brigar com as arestas.
  - A faixa da unidade mostra:
    - verde quando todos os nós estão firmes;
    - laranja na unidade do próximo passo;
    - neutra nas demais;
    - o título da aula e "N de M" firmes.
- **Clique:**
  - liberado, andamento ou próximo passo abrem a aula (`#/aula/...`). Se a aula só está planejada, abre o estudo do curso pedindo essa aula (`#/estudo/:course?lesson=`), o mesmo caminho do plano;
  - frágil abre `#/revisao/:course/:lesson` da aula da unidade onde o nó está, se essa aula tem cartões. Se não tem, abre a aula. Isso vale também quando a nota fraca veio de outro curso;
  - trancado mostra um balão "precisa de: X, Y" com os labels.
- **Curso sem conceitos:** estado vazio com o botão "Montar o mapa", que mostra progresso enquanto roda, mensagem com "tentar de novo" se falhar, e recarrega a trilha ao terminar. Curso com conceitos em parte dos itens mostra os que tem; as unidades sem conceitos aparecem como uma faixa com um nó só, com o título da aula, e o botão continua disponível.
- **Cartão no Hoje:** "Próximo na trilha: <conceito> · <curso>", que leva à trilha.
- Ícones novos em `icons.data.ts` (cadeado, play, livro já existe), no traço de 16 px dos demais.

### Documentação e evals

- ADR 0019, "Grafo de conceitos no plano do curso". Registra a fonte, o formato, a regra de estado e o adiamento das tabelas no índice. O 0012 aponta para ele.
- Casos de eval:
  - `author-course`: todo item tem `concepts` válidos, e há pelo menos uma bifurcação real em curso de 5 ou mais aulas;
  - `author-map`, novo: preserva ids e títulos e devolve dependências mínimas.
- `check:evals` vai acusar drift. A rodada ao vivo e a baseline nova só com o "sim" do Pablo.

## Decisões tomadas por mim (para o Pablo conferir)

- **Liberação pede base "de pé", não firme.** Um conceito libera quando os pré-requisitos estão estudados e não frágeis. Se exigisse firme (2 avaliações com média de 80 ou mais), terminar uma aula com uma nota boa ainda deixaria a próxima trancada.
- **Sem tabelas no índice agora.** Não há consumidor de consulta. Entram com o item 2 ou com o orientador.
- **O orientador fica de fora desta rodada.**
- **A aula continua guardando só ids de conceito.** O `label` e o `requires` vêm do plano, e um conceito novo da aula herda as dependências do item.
- **O próximo passo ignora os frágeis.** A cor amarela já chama para a revisão.
- **Layout feito à mão**, sem biblioteca, porque cada unidade tem no máximo 5 nós.
- **Aula concluída sem nota** deixa os conceitos dela em andamento: não ficam verdes, mas liberam os dependentes.
- **Aula sem `concepts` usa os do plano** para casar com as notas, e "Montar o mapa" não reescreve aulas.
- **Clique em frágil abre a revisão da aula da própria unidade**, ou a aula, se ela não tiver cartões.
- **Conceito repetido entre unidades:** vale o primeiro na ordem do plano.
- **"Montar o mapa" em curso parcial** preserva os itens que já têm conceitos.

## O que fica com o construtor

- Os nomes exatos de funções, tipos e componentes, e como dividir os commits.
- A geometria do SVG (espaçamentos, raio, curvas), desde que siga o esboço B.
- Se o próximo passo do Hoje vem na resposta do Hoje ou de uma chamada à trilha, respeitando o limite acima.
- Os textos dos casos de eval.
