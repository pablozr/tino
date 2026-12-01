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
- **Uma pasta por agente.** Hoje os agentes ficam todos em `packages/agent`, mas a lógica de cada papel fica num lugar e os prompts dele ficam juntos em `prompts/`. A proposta é que cada papel tenha a sua pasta com o que é só dele:
  - o código que roda o agente;
  - os prompts `.system.md` e `.user.md`;
  - o conjunto de ferramentas;
  - as opções de modelo.

  O que é compartilhado não muda de lugar: `run/`, `stream/`, `structured/`, `tools/` (as ferramentas, não os conjuntos), `config/` e `env/`. As pastas, em `src/agents/`:
  - `tutor/` (chat e entrevista);
  - `session/`;
  - `author/`;
  - `research/`;
  - `grader/`.

  O juiz continua em `packages/evals`. Os nomes das pastas seguem os papéis do `RunRecord` e do `models.config.ts`, e esse nome é o mesmo que aparece no trace do Langfuse. A mudança é só de lugar, sem trocar comportamento. Como muda os caminhos dos prompts, deve ser feita junto de uma baseline nova dos evals.
- **Servidor MCP do Tino para fora do app.** As mesmas ferramentas (criar curso, escrever aula, ler estado, buscar) expostas para o Claude Code e o Claude Desktop, para estudar sem abrir o app.

## Refinamento e eficiência de tokens

Uma fase só de polimento, sem recurso novo: gastar menos da assinatura por turno sem piorar o orientador. Toda mudança aqui passa pelos evals, que medem qualidade e custo antes e depois.

- **Medir antes de cortar.** Registrar tokens de entrada, saída e cache por turno e por ferramenta (o SDK já devolve o uso no resultado) e mostrar a média nos relatórios dos evals. Sem esse número, nenhum corte é decidido.
- **Langfuse para calibrar acerto e eficiência.** Ferramenta da fase de calibração, não parte do produto. Cada execução vira um trace no Langfuse Cloud gratuito. O trace leva o papel do agente, o modelo, a versão do prompt, cada ferramenta com tempo e tokens, e o custo. Serve para achar onde o contexto e as ferramentas gastam e para comparar antes e depois de cada corte. A integração é um adaptador fino sobre o `RunRecord` (`packages/agent/src/run/run-recorder.ts`), que já mede tudo isso.
  - **Onde liga:**
    - nas rodadas locais de eval, que usam fixtures fictícias;
    - no uso real do app, na máquina do mantenedor, para calibrar com conversas de verdade. Os dados são do próprio mantenedor, e o texto já vai para a Anthropic de qualquer forma. O Langfuse é um segundo lugar guardando esses dados, aceito só nesta fase.
  - **Desligado por padrão:** só envia com as chaves do Langfuse no ambiente (`LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`). Sem elas, nada sai. Quem baixar o projeto nunca manda dados para o Langfuse de ninguém.
  - **Máscara sempre ligada:** uma função `mask` roda na máquina antes do envio e troca dados pessoais do perfil e das conversas por `[REDACTED]`. Tokens, tempos e a estrutura do trace continuam inteiros.
  - **Retenção curta** no projeto do Langfuse: os traces somem depois de 30 dias.
  - **Quando sai:** quando os evals mostrarem acerto e custo por turno estáveis numa meta definida no começo desta fase. Aí o envio a partir do app é removido do código, não só desligado.
  - **Fica de fora:** pipeline de eval, datasets e juiz no Langfuse, e CI. Os evals continuam locais, na assinatura do mantenedor, e o projeto sai calibrado para quem usa não precisar mexer neles (`packages/evals/README.md`).
  - **Para uma empresa** (referência, não plano):
    - o Cloud com DPA basta na maioria dos casos;
    - servidor próprio só se um contrato ou uma lei proibir o dado de sair, se o volume tornar o Cloud caro, ou se já houver plataforma interna. O self-hosted v3 exige Postgres, ClickHouse, Redis e armazenamento S3.
- **Prompt de sistema enxuto.** Revisar `tutor.system.md` seção a seção: o que os evals mostram que não muda comportamento sai. Liga com os guias sob demanda (seção Agente).
- **Cache de prompt estável.** Manter fixa a parte inicial do contexto (prompt, ferramentas, perfil) e pôr o que muda a cada turno no fim, para o cache valer entre turnos.
- **Ferramentas que devolvem menos.** `read_study_state`, `read_lesson` e `search_vault` devolvem só o que a pergunta precisa (trechos em vez de páginas inteiras, sem gabarito quando não é preciso).
- **Histórico da conversa resumido.** Conversas longas de estudo mandam ao modelo um resumo das partes antigas, não o texto inteiro.
- **Pensamento e esforço por tarefa.** Rever, com os evals, quando o chat precisa de pensamento e em que nível de esforço (ADRs 0013, 0014 e 0016).
- **Respostas ricas com parcimônia.** Diagramas e tabelas custam tokens: os evals conferem que a seção "Formato" do prompt não faz o orientador desenhar sem necessidade.

## Engenharia

- **Proteção do `main`** com fluxo de branch e PR.
- **Cobertura de testes** no CI e no README.
- **Releases e changelog automáticos** a partir dos Conventional Commits.
- **Empacotamento do Electron** (decisão em aberto no ADR 0001).
- **Evals de injeção por repositório e por página web**, quando o app ler repositórios e a web.
