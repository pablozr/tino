# Roteiro: ideias para depois do núcleo

Ideias aprovadas em conversa para depois do núcleo da Fase 1. Os itens implementados estão marcados. A ordem das ideias em aberto é sugerida.

## Núcleo que vem antes (Fase 1)

Sessão do dia, player de aula, orientador com ferramentas, Quadro, índice SQLite (arquivos, busca e estatísticas), evals do orientador e CI. Só depois disso entram os itens abaixo.

## Conhecimento

1. **Grafo de conceitos (feito).** A trilha deriva os conceitos e pré-requisitos do plano do curso e das aulas. O índice SQLite guarda as ligações de pré-requisito para o orientador consultar. A trilha indica o próximo passo. [ADR 0019](adr/0019-grafo-de-conceitos-no-plano.md) e [ADR 0020](adr/0020-dominio-revisao-e-padroes-de-erro.md).
2. **Domínio por conceito, com esquecimento (feito).** As notas determinam o domínio, com ajuste pela retenção estimada dos cartões já revisados. O perfil e a trilha usam esse valor. [ADR 0020](adr/0020-dominio-revisao-e-padroes-de-erro.md).
3. **Repetição espaçada por conceito (feito).** A sessão do dia prioriza cartões vencidos de pré-requisitos do próximo passo. Se sobrar espaço, antecipa até três cartões desses pré-requisitos com vencimento nos próximos dois dias. [ADR 0020](adr/0020-dominio-revisao-e-padroes-de-erro.md).
4. **Registro de erros recorrentes (feito).** Uma avaliação pode registrar um padrão de erro identificado pela opção escolhida ou pelo corretor. O orientador recebe os padrões recorrentes, e a trilha mostra os erros mais frequentes. [ADR 0020](adr/0020-dominio-revisao-e-padroes-de-erro.md).
5. **Calibração de confiança (feito).** Ao enviar uma resposta, o aluno marca o quanto tem certeza. A trilha compara certeza com acerto, e um chute certo volta mais cedo na revisão. [ADR 0021](adr/0021-calibracao-de-confianca.md).
6. **Evidência dos projetos reais.** O agente liga conceitos ao código do aluno. Uso em projeto conta como evidência de domínio mais forte que acerto em exercício. [Design proposto](superpowers/specs/2026-12-10-evidencia-projetos-design.md), rumo decidido (o tino procura nas pastas liberadas, caminho B); formato do vault, peso e contestação aguardam decisão do Pablo, e a leitura só liga depois da prova paga de injeção por repositório.
7. **Explicar com as próprias palavras (feito).** O corretor pode fazer uma pergunta sobre um passo fraco do raciocínio em um exercício escrito. O aluno responde ou pula antes de ver a correção. A primeira resposta define a nota. [ADR 0022](adr/0022-pergunta-sobre-o-raciocinio.md).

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
- **Empacotamento do Electron no Windows x64** (feito). O instalador NSIS por usuário é gerado por `npm run dist`, conforme o [ADR 0015](adr/0015-empacotamento-windows.md). Em aberto: assinatura de código, atualização automática, job de CI para o instalador e ícone próprio.
- **Evals de injeção por repositório e por página web**, quando o app ler repositórios e a web.
