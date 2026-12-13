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

- **Provedores e seletor de modelo (feito).** Login por conta, sem senha no tino, para Claude e Codex. A tela Configurações > Provedores mostra o estado de instalação e o passo de login de cada um; o seletor de provedor, modelo e esforço ficou na caixa de mensagem do chat, e a escolha fica salva. O seletor aparece por padrão desde o card 250; `VITE_TINO_ENGINE_PICKER=0` no build do front volta ao chat sem o seletor. Aplicar a escolha ao chat no servidor ainda depende de `VITE_TINO_ENGINE_PICKER=1` no ambiente, e o Codex aparece com o piloto desligado. [ADR 0027](adr/0027-provedores-de-modelo.md) · [PRs #175](https://github.com/pablozr/tino/pull/175), [#180](https://github.com/pablozr/tino/pull/180), [#182](https://github.com/pablozr/tino/pull/182) e [#179](https://github.com/pablozr/tino/pull/179).
- **Piloto Codex CLI (feito, desligado por padrão).** O chat pode rodar no runtime Codex, opt-in pela assinatura ChatGPT. A main mantém o piloto desligado por padrão. [ADR 0027](adr/0027-provedores-de-modelo.md) · [PR #169](https://github.com/pablozr/tino/pull/169).
- **Guias sob demanda (descartado).** O guia de aulas já entra apenas no papel de autoria, e movê-lo para uma skill acrescentaria uma chamada. A sondagem do card 131 também descartou adiar guias do chat pelo ganho pequeno e pelo risco de atrasar instruções. [PR #28 encerrado](https://github.com/pablozr/tino/pull/28) · [quadro de medições, PR #95](https://github.com/pablozr/tino/pull/95).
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

## Aulas mais visuais

- **Aulas com blocos visuais (feito).** O autor já recebe instruções para usar diagramas quando explicam melhor. A aula exibe Mermaid e ilustrações SVG ampliáveis, exemplos, tabelas, índice “Nesta aula” e código colorido. Tabelas, notas e mapa de conceitos receberam ajustes de leitura. Diagramas e ilustrações usam o próprio título como nome para o leitor de tela. [PRs #15](https://github.com/pablozr/tino/pull/15), [#16](https://github.com/pablozr/tino/pull/16), [#18](https://github.com/pablozr/tino/pull/18), [#79](https://github.com/pablozr/tino/pull/79), [#80](https://github.com/pablozr/tino/pull/80) e [#82](https://github.com/pablozr/tino/pull/82).
- **Alto contraste do Windows (entregue).** Controles, ícones e mapa da Trilha usam as cores do sistema. O Mermaid segue a paleta do Windows e continua como imagem. Falta a conferência manual com o alto contraste real do Windows. As ilustrações em SVG livre conservam as cores próprias. [Auditoria](superpowers/specs/2026-12-11-auditoria-alto-contraste.md) · [PRs #90](https://github.com/pablozr/tino/pull/90), [#91](https://github.com/pablozr/tino/pull/91) e [#94](https://github.com/pablozr/tino/pull/94).
- **Estudo só com teclado (auditoria entregue).** O percurso do dia passou por Hoje, aula, exercício, revisão, Trilha e orientador. O card 148 trata dos pontos de foco em Hoje, após enviar exercício ou último cartão e no índice “Nesta aula”. [Auditoria](superpowers/specs/2026-12-11-auditoria-teclado.md) · [PR #93](https://github.com/pablozr/tino/pull/93).
- **Fórmulas nas aulas (feito).** A aula desenha fórmulas com KaTeX, em MathML. O Narrador lê a estrutura da fórmula, e o app empacotado mostra igual ao navegador. A cópia do KaTeX do Mermaid fica separada e só carrega em diagrama com fórmula. [Conferência](superpowers/specs/2026-12-11-formulas-narrador-e-app.md) · [PR #117](https://github.com/pablozr/tino/pull/117).

## Refinamento e eficiência de tokens

Uma fase só de polimento, sem recurso novo: gastar menos da assinatura por turno sem piorar o orientador. Toda mudança aqui passa pelos evals, que medem qualidade e custo antes e depois.

- **Medição de referência (feito).** O relatório de evals já mostra entrada, saída, gravação e leitura de cache por tentativa, caso, suíte e papel. A rodada de referência foi atualizada após os ajustes de correção e honestidade. A medição por chamada e tamanho dos retornos de ferramentas entrou no PR #60. [ADR 0010](adr/0010-avaliacao-do-orientador.md) · [PRs #22](https://github.com/pablozr/tino/pull/22), [#24](https://github.com/pablozr/tino/pull/24) e [#60](https://github.com/pablozr/tino/pull/60).
- **Quadro de técnicas (feito).** Reúne as estimativas locais por turno e por sessão, com riscos, técnicas descartadas e limites do SDK. As estimativas usam cenários diferentes. A rodada conjunta rodou no card 198: 38 casos, 60/64 tentativas aprovadas e custo 15,1% menor que no card 30; o efeito de cada técnica sozinha não foi medido. [Estudo original](superpowers/specs/2026-12-10-economia-tokens.md) · [Quadro de medições](economia-tokens-medicoes.md) · [PR #95](https://github.com/pablozr/tino/pull/95).
- **Langfuse para calibrar acerto e eficiência (em aberto).** A integração opcional está no [PR #67](https://github.com/pablozr/tino/pull/67), com a retenção pendente de decisão no card 134. Cada execução vira um trace no Langfuse Cloud gratuito. O trace leva o papel do agente, o modelo, a versão do prompt, cada ferramenta com tempo e tokens, e o custo. Serve para achar onde o contexto e as ferramentas gastam e para comparar antes e depois de cada corte. A integração é um adaptador fino sobre o `RunRecord` (`packages/agent/src/run/run-recorder.ts`), que já mede tudo isso.
  - **Onde liga:**
    - nas rodadas locais de eval, que usam fixtures fictícias;
    - no uso real do app, na máquina do mantenedor, para calibrar com conversas de verdade. Os dados são do próprio mantenedor, e o texto já vai para a Anthropic de qualquer forma. O Langfuse é um segundo lugar guardando esses dados, aceito só nesta fase.
  - **Desligado por padrão:** só envia com as chaves do Langfuse no ambiente (`LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`). Sem elas, nada sai. Quem baixar o projeto nunca manda dados para o Langfuse de ninguém.
  - **Máscara sempre ligada:** uma função `mask` roda na máquina antes do envio e troca dados pessoais do perfil e das conversas por `[REDACTED]`. Tokens, tempos e a estrutura do trace continuam inteiros.
  - **Meta de retenção:** apagar traces após 30 dias. O card 134 identificou que o plano gratuito limita a consulta a 30 dias e que a exclusão exige os IDs dos traces. A decisão sobre como aplicá-la está pendente.
  - **Quando sai:** quando os evals mostrarem acerto e custo por turno estáveis numa meta definida no começo desta fase. Aí o envio a partir do app é removido do código, não só desligado.
  - **Fica de fora:** pipeline de eval, datasets e juiz no Langfuse, e CI. Os evals continuam locais, na assinatura do mantenedor, e o projeto sai calibrado para quem usa não precisar mexer neles (`packages/evals/README.md`).
  - **Para uma empresa** (referência, não plano):
    - o Cloud com DPA basta na maioria dos casos;
    - servidor próprio só se um contrato ou uma lei proibir o dado de sair, se o volume tornar o Cloud caro, ou se já houver plataforma interna. O self-hosted v3 exige Postgres, ClickHouse, Redis e armazenamento S3.
- **Técnicas de economia entregues (efeito isolado não medido).** O pacote foi medido junto na rodada paga do card 198: 38 casos, 60/64 tentativas aprovadas, criação 3/3 e custo 15,1% menor que no card 30. O efeito de cada técnica sozinha não foi medido.
  - Ler só a evidência relevante na web, encurtar a entrega dos tópicos ao chat e recuperar uma proposta por vez. [ADR 0017](adr/0017-papel-research-e-descoberta.md) · [PRs #26](https://github.com/pablozr/tino/pull/26) e [#77](https://github.com/pablozr/tino/pull/77).
  - Manter um prefixo estável para reaproveitar o cache e reduzir o contexto variável com retornos menores de estado, aula e busca no cofre, além de um resumo na reabertura de conversas longas. [PRs #25](https://github.com/pablozr/tino/pull/25), [#27](https://github.com/pablozr/tino/pull/27), [#34](https://github.com/pablozr/tino/pull/34) e [#55](https://github.com/pablozr/tino/pull/55).
  - Reduzir o prompt do orientador, usar diagramas e tabelas conforme a necessidade e diminuir a entrada e a saída do autor com resumos seletivos e cartões sem redundância. [PRs #38](https://github.com/pablozr/tino/pull/38), [#56](https://github.com/pablozr/tino/pull/56), [#58](https://github.com/pablozr/tino/pull/58) e [#76](https://github.com/pablozr/tino/pull/76).
  - Esforço menor no mapa parcial (feito). [ADR 0013](adr/0013-modelo-por-tarefa.md) · [ADR 0016](adr/0016-effort-medium-fora-do-chat.md) · [PR #35](https://github.com/pablozr/tino/pull/35).

- **Pilotos em aberto.**
  - Modelo mais leve no mapa parcial. [PR #63](https://github.com/pablozr/tino/pull/63).
  - Adiar a carga de definições de ferramentas raras no chat, desligado por padrão. [PR #78](https://github.com/pablozr/tino/pull/78).

## Engenharia

- **Proteção do `main`** com fluxo de branch e PR.
- **Cobertura de testes** no CI e no README.
- **Releases e changelog automáticos (feito).** O workflow `release` roda em tag `vX.Y.Z`: confere a versão do app, gera as notas a partir dos Conventional Commits com o git-cliff e publica o instalador e o zip portátil junto ([PR #198](https://github.com/pablozr/tino/pull/198)). O gerador de notas local entrou no [PR #64](https://github.com/pablozr/tino/pull/64).
- **Empacotamento do Electron no Windows x64 (feito).** Instalador NSIS por usuário e zip portátil para o Smart App Control, conforme o [ADR 0015](adr/0015-empacotamento-windows.md); o que já está na main está em Primeira versão Windows, abaixo. Em aberto: assinatura de código.
- **Testes de front-end com DOM e axe (feito).** O happy-dom sustenta um teste de interação real do seletor de modelo ([PR #184](https://github.com/pablozr/tino/pull/184)), e o axe-core roda na tela de Provedores e no seletor aberto ([PR #185](https://github.com/pablozr/tino/pull/185)).
- **Evals de injeção por repositório e por página web (casos preparados, sem rodada paga).** Os casos ficam fora da suíte ativa: repositório no [PR #68](https://github.com/pablozr/tino/pull/68) e página web no [PR #188](https://github.com/pablozr/tino/pull/188). A rodada paga só roda quando o Pablo pedir.

### Primeira versão Windows

- **Instalador (entregue).** Instalador NSIS por usuário, em pt-BR, com desinstalador e atalho do Tino ([PR #206](https://github.com/pablozr/tino/pull/206)), em pasta própria `Tino` ([PR #208](https://github.com/pablozr/tino/pull/208)). O zip portátil mantém o `electron.exe` original, que o Smart App Control aceita ([PR #205](https://github.com/pablozr/tino/pull/205)), e o app usa o ícone Retoma ([PR #203](https://github.com/pablozr/tino/pull/203)). O workflow testa o app empacotado ([PR #201](https://github.com/pablozr/tino/pull/201)) e confere que atualizar e desinstalar preservam os estudos ([PR #204](https://github.com/pablozr/tino/pull/204)).
- **Atualização automática (em andamento).** Já na main: o aviso de versão pronta ([PR #210](https://github.com/pablozr/tino/pull/210)), a versão instalada e a conferência em Configurações ([PR #212](https://github.com/pablozr/tino/pull/212)), o link para as notas da versão ([PR #220](https://github.com/pablozr/tino/pull/220)) e a nova tentativa quando o servidor não sobe ([PR #233](https://github.com/pablozr/tino/pull/233)). Em revisão: baixar e instalar ao sair ([PR #216](https://github.com/pablozr/tino/pull/216)), falha de download que mantém a versão atual ([PR #224](https://github.com/pablozr/tino/pull/224)), notas em pt-BR ([PR #218](https://github.com/pablozr/tino/pull/218)), SHA-256 do download ([PR #238](https://github.com/pablozr/tino/pull/238)) e o ensaio do update no CI ([PR #215](https://github.com/pablozr/tino/pull/215)). Como não há assinatura, o download pode passar pelo aviso do SmartScreen.
- **Uso sem internet (em andamento).** O app abre e lê os estudos no computador; o orientador e a atualização usam a internet. O ensaio com o app instalado sem conexão está em andamento (card 314), sem PR aberto.
- **Log de diagnóstico (em revisão).** O log rotativo, sem conteúdo de estudo nem segredos, está no [PR #236](https://github.com/pablozr/tino/pull/236).
- **Barra de título (em revisão).** A opção integrada, com título e data na barra do Windows, está no [PR #234](https://github.com/pablozr/tino/pull/234).
- **Pastas e ensaios do Windows (em revisão).** Abrir as pastas de estudos e de logs ([PR #240](https://github.com/pablozr/tino/pull/240) e [PR #229](https://github.com/pablozr/tino/pull/229)), o ensaio com usuário de nome acentuado ([PR #235](https://github.com/pablozr/tino/pull/235)), a desinstalação sem sobras ([PR #222](https://github.com/pablozr/tino/pull/222)) e a primeira abertura com perfil isolado ([PR #217](https://github.com/pablozr/tino/pull/217)).
- **Docs de uso (entregue).** Primeiros passos ([PR #227](https://github.com/pablozr/tino/pull/227)), uso com atualizar e desinstalar ([PR #221](https://github.com/pablozr/tino/pull/221)), solução de problemas ([PR #230](https://github.com/pablozr/tino/pull/230)), privacidade ([PR #232](https://github.com/pablozr/tino/pull/232)), README e guia visual e técnico ([PR #228](https://github.com/pablozr/tino/pull/228)), glossário da interface ([PR #237](https://github.com/pablozr/tino/pull/237)) e CONTRIBUTING em pt-BR ([PR #239](https://github.com/pablozr/tino/pull/239)). Em revisão: acessibilidade ([PR #241](https://github.com/pablozr/tino/pull/241)) e perguntas frequentes ([PR #242](https://github.com/pablozr/tino/pull/242)).
