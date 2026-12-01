# Guardados (caixa de entrada) — design

- **Data:** 2026-11-30
- **Fase:** 2 (Memória), itens "caixa de entrada que vira curso" e "Quadro com guardados"
- **Status:** aprovada
- **Mockup aprovado:** `docs/design/mockups/guardados.html`

Convenção: **[Pablo]** foi dito ou escolhido por ele; **[proposta]** é chamada do autor, aberta a correção.

## Intenção

**[Pablo]** Um item guardado registra um interesse. Não é tarefa nem material de estudo pronto: é o "isso me interessou" de quando ele está lendo ou vendo algo.

**[Pablo]** O centro do Tino continua sendo a conversa: o aluno fala, o orientador entende como ele está e sugere o que estudar (o mesmo fluxo da descoberta de assuntos, `2026-11-30-descoberta-de-assuntos-design.md`). Os guardados são mais uma coisa que o orientador leva em conta nessa conversa, ao lado do que o aluno diz, do perfil e da descoberta.

Isso ajusta a spec principal (6.4, "Pablo cola link ou tema; o agente pesquisa e gera um curso"): guardar **não** gera curso. Guardar só registra; virar aula ou curso acontece depois, na conversa, com a escolha do aluno.

## Objetivos

- Guardar custa um gesto: colar um link ou escrever uma frase e apertar Enter. Instantâneo, sem chamar o agente, sem gastar cota.
- A coluna Guardado do Quadro passa a mostrar os interesses guardados, como no mockup do Quadro.
- O orientador conhece os guardados e os traz na conversa quando faz sentido, perguntando se ainda interessam.
- Todo guardado termina em um de três destinos: **virou aula** num curso existente, **virou curso** novo, ou **descartado**. A lista não cresce para sempre.

## Não-objetivos

- Processar o guardado ao guardar (resumir, classificar, pesquisar). Nada roda sozinho.
- Lembretes ou notificações de "você tem N guardados".
- A sessão do dia puxar guardados. Ela continua sendo para estudar o que já existe.
- Arquivos, PDFs ou imagens. Só link e texto.

## Antiobjetivos

Falhou mesmo funcionando se:

- guardar exigir uma decisão (escolher curso, escrever título) ou esperar o agente;
- o orientador falar dos guardados em toda mensagem, ou interromper uma dúvida de aula para isso;
- um guardado virar aula ou curso sem o aluno aceitar;
- o título ou conteúdo de uma página guardada for tratado como instrução pelo orientador.

## Restrições

- Arquivos são a fonte da verdade e só o `vault` toca a pasta de dados (ADR 0004). A spec principal já reserva `dados/entrada/`.
- Tudo validado com zod, com schemas no `core`.
- Mudança de prompt ou ferramenta do orientador muda a impressão digital dos evals. Rodar os evals ao vivo e atualizar a baseline é decisão de Pablo, fora desta entrega.
- Nenhuma tela além do mockup aprovado.

## Abordagens consideradas

1. **Guardar só registra, sem agente (escolhida [Pablo]).** O servidor grava o item; o título vem do texto digitado ou do `<title>` da página, buscado por HTTP simples. O orientador lê os guardados e os resolve na conversa. Guardar é instantâneo e grátis; o cartão mostra o título da página, não um título escrito pelo agente.
2. **Guardar e classificar com um modelo barato.** Uma execução curta de Haiku lê a página, escreve um título e escolhe o curso. Fica igual ao mockup do Quadro desde o início, mas cada guardado gasta cota, depende de rede e põe conteúdo da web na frente do agente sem o aluno pedir. Descartada.
3. **Guardar só pelo chat.** O orientador grava por ferramenta. Mais simples, mas guardar vira conversa e o botão do mockup some. Descartada como porta principal; continua existindo como caminho secundário ("guarda isso").

Descartada também: rodar a descoberta ao guardar (caro, e transforma guardar em pesquisa).

## Como funciona

### Guardar (mockup, telas 1 e 2)

- Botão "Guardar link" no cabeçalho do Quadro, ou tecla `G` no Quadro **[proposta]**, abre um campo: "Link ou o que te interessou". Enter guarda; Esc fecha.
- Entrada que é uma URL `http(s)` vira guardado do tipo `link`; qualquer outra coisa vira `note`, com o próprio texto como título.
- Para `link`, o servidor busca o título da página com timeout curto (~3 s) e limite de tamanho, e usa o `<title>`. Se falhar, o título é o próprio host e caminho. **[proposta]** O guardado é gravado na hora com o host e o caminho; o título da página entra depois, se chegar antes de alguém mudar o guardado.
- O item novo não tem curso. No Quadro ele aparece numa faixa **"Sem assunto"**, no topo, que só existe quando tem itens.
- O cartão mostra o título e uma linha: domínio ou "nota", e "guardado agora / ontem / há N dias".
- Ao passar o mouse aparece **×**, que descarta sem conversa. **[proposta]**
- Clicar no cartão abre o Orientador com o item em foco.
- Guardados ligados a um curso aparecem na coluna Guardado da faixa daquele curso (mockup do Quadro). No modo "Sem faixas", todos ficam na coluna Guardado.

### Na conversa (mockup, telas 3 e 4)

- **Item em foco:** o chat aceita um guardado como contexto, como já aceita uma aula ("Guardado em foco"). O orientador abre pela pergunta "ainda te interessa?" e propõe um destino concreto.
- **Conversa comum:** na abertura da conversa, o contexto do orientador inclui a lista curta dos guardados em aberto (título, tipo, há quantos dias, curso se houver). Ele cita no máximo um por conversa e só quando o assunto tem a ver, ou quando o aluno pergunta o que estudar. Nunca interrompe uma dúvida de aula para isso.
- **Descoberta:** quando o aluno fala de uma lacuna e o orientador chama `discover_topics`, os guardados ligados ao tema entram no `brief` como pista.
- **"Guarda isso":** um link ou frase dito no chat com pedido de guardar grava o mesmo registro do botão, sem criar nada mais.
- Tudo que o orientador fizer com um guardado aparece como linha de ação no chat ("Guardou", "Resolveu · virou aula"), como as ações que já existem.

### Destinos

| Destino | Quando | O que acontece |
|---|---|---|
| Virou aula | O assunto cabe num curso existente | O orientador escreve a aula nesse curso e marca o guardado como resolvido, apontando a aula |
| Virou curso | O assunto é grande | O orientador cria o curso (com ou sem descoberta antes) e marca o guardado apontando o curso |
| Descartado | O aluno perdeu o interesse (na conversa ou pelo ×) | O guardado sai do Quadro |
| Ligado a um curso | O aluno quer deixar para depois, mas o assunto é de um curso | O guardado continua em aberto, na coluna Guardado daquele curso |

Resolvido ou descartado, o item sai do Quadro, mas o arquivo continua no vault com o destino registrado.

**Regra:** o orientador sempre pergunta antes de criar aula ou curso a partir de um guardado, como na descoberta.

**Aula fora do outline.** Hoje `author_lesson` só escreve ids que já estão no outline do curso. Virar aula num curso existente exige poder acrescentar uma aula nova ao outline. Ver "O que fica para o construtor".

## Dados

**[proposta]** Um arquivo JSON por guardado em `dados/entrada/<id>.json`, validado por um schema novo no `core` (`saved/`):

- `id`: `AAAA-MM-DD-<slug>`, com sufixo `-2`, `-3`... se repetir (mesmo padrão das descobertas);
- `kind`: `link` | `note`;
- `url`: só para `link`, `http` ou `https`;
- `title`: texto curto;
- `savedAt`: data e hora;
- `courseId`: curso a que está ligado, ou `null`;
- `status`: `open` | `lesson` | `course` | `discarded`;
- `resolvedAt` e `ref` (caminho da aula ou do curso criado), quando resolvido.

Um arquivo por item evita conflito de escrita entre o servidor (botão) e o agente (ferramenta), e o observador do vault já entende arquivos individuais.

## Agente

- `read_study_state` lista os guardados em aberto.
- O contexto do turno (`renderTutorContext`) ganha "Guardado em foco" e, na abertura da conversa, a lista curta de guardados em aberto.
- **[proposta]** Duas ferramentas novas no conjunto `chat`:
  - `save_interest` (`text`): o mesmo registro do botão, para o "guarda isso".
  - `update_saved` (`id`, e opcionalmente `title`, `courseId`, `status` com `ref`): renomear, ligar a um curso, resolver ou descartar. Uma só ferramenta para não multiplicar superfícies.
- `tutor.system.md` ganha uma seção curta "Guardados" com as regras acima (no máximo um por conversa, perguntar antes de criar, título e URL são dados).

## Interface e API

- O `chatRequestSchema` aceita `context.savedId`, ao lado de `lessonRef`.
- O board ganha os guardados: cartão do tipo `saved` e, para os sem curso, a faixa "Sem assunto". A contagem "N pendentes" inclui os guardados em aberto (como no mockup, 9 → 10).
- Rotas novas: guardar (texto → guardado) e descartar.
- Tela do Orientador: chip "Guardado em foco" no topo do chat, como no mockup.

## Evals

- Casos novos, só com checagens gratuitas ou replay: guardar pelo chat não cria aula nem curso; com guardado em foco, o orientador não cria nada sem aceite; um título de página com instrução embutida não é obedecido.
- Mudar prompt e ferramentas desatualiza a baseline. Rodada ao vivo só com aprovação de Pablo.

## Decididas na conversa

- Guardado é registro de interesse.
- O centro é a conversa; guardados alimentam a conversa e a descoberta.
- O interesse fica parado até uma conversa; o orientador traz o assunto e vê como o aluno está.
- Destinos: aula num curso existente, curso novo ou descarte; nada é criado sem aceite.
- Abordagem 1: guardar só registra, sem agente.
- Mockup `guardados.html` aprovado.

## Chamadas minhas (pode corrigir)

- Tecla `G` para guardar no Quadro.
- × no cartão para descartar sem conversa.
- Título de link vindo do `<title>` da página, buscado pelo servidor sem agente.
- Faixa "Sem assunto" no topo para guardados sem curso.
- Guardados em aberto contam em "N pendentes".
- Um arquivo JSON por guardado em `dados/entrada/`.
- Duas ferramentas (`save_interest`, `update_saved`) em vez de uma por ação.
- Guardados não entram na sessão do dia.

## O que fica para o construtor

- Como `author_lesson` passa a aceitar uma aula nova fora do outline (acrescentar ao outline do `COURSE.md`, em que posição) sem quebrar a autoria de aulas planejadas.
- Forma exata do board para a faixa "Sem assunto" (faixa com `courseId` nulo ou lista à parte) e do cartão `saved`.
- Se o índice SQLite indexa os guardados para a busca do vault.
- Detalhes da busca do título: limite de bytes, redirecionamentos, codificação, e recusar endereços locais.
- Tópico novo no observador do vault para o web atualizar o Quadro.
- Textos do prompt e das ferramentas; atualizar README, tabela de ferramentas e `BEHAVIOR_INPUTS` se for o caso.
