# 0027 Provedores de modelo no agente

- **Status:** Aceito
- **Data:** 2026-12-11
- **Decidido por:** Pablo
- **Piloto:** Codex CLI, só no chat
- **Card:** 202

## Contexto

O tino usa o Claude Agent SDK com o login local do Claude Code. [ADR 0003](0003-agente-pela-assinatura.md) registra essa decisão. O [ADR 0005](0005-camadas-e-portas-no-core.md) mantém o domínio independente do SDK e deixa a composição no servidor. A fronteira do agente, porém, ainda passa tipos do Claude por `QueryFn`, `map-sdk-message`, `structured-query`, `run-recorder`, `agent-options`, `models.config`, `clean-env` e `classify-error`. O contrato de entrada de uma ferramenta já está em `defineTool`: Zod valida os argumentos e a operação recebe um `ToolContext`.

A introdução de outro motor deve conservar as regras do chat, o isolamento do cofre e o modo de assinatura atual. Pablo aprovou o desenho em quatro fases e escolheu o Codex CLI para o piloto. A adoção do segundo motor depende dos resultados do piloto.

## Decisão

Criar a porta interna `ModelRuntime` em `packages/agent`. Ela é usada pelos fluxos do agente e por um motor falso em testes. O servidor escolhe o adaptador na composição. `TutorPort`, `GraderPort`, o formato do cofre e o protocolo do app continuam com seus contratos públicos. O motor Claude é o padrão e o primeiro adaptador. Cada operação inicia com um motor definido e o conserva até terminar, inclusive em reparos. Ao faltar login, atingir limite ou ocorrer erro, o app usa as reservas já previstas para a operação e mostra o motivo. A troca de motor precisa ser uma escolha explícita.

```mermaid
flowchart LR
  App["App · HTTP local"] --> Server["Servidor local · composição"]
  Server --> Agent["Agente · chat, autoria, correção"]
  Agent --> Runtime["Porta ModelRuntime"]
  Runtime --> Claude["Adaptador Claude · primeiro"]
  Runtime --> Pilot["Segundo adaptador · piloto no chat"]
  Claude -->|MCP em processo| Dispatch["Despacho de ferramentas · ToolContext"]
  Pilot -->|MCP por HTTP local| MCP["Servidor local · rota MCP"]
  Desktop["Claude Desktop"] -->|stdio| Launcher["Lançador tino"]
  Launcher -->|MCP por HTTP local| MCP
  MCP --> Dispatch
  Dispatch -->|escritas| Queue["Fila serialize do servidor"]
  Queue --> Vault["Cofre via VaultPort"]
  Dispatch -->|leituras| Vault
```

### Contrato interno

```ts
type ModelRuntime = {
  run(request: RunRequest, tools: ScopedTools, signal: AbortSignal): AsyncIterable<RuntimeEvent>
}

type RunRequest = {
  runId: string
  role: Role
  messages: readonly NeutralMessage[]
  output: { kind: "text" } | { kind: "structured"; jsonSchema: JsonSchema }
  limits: { maxRounds: number; deadlineMs: number; maxCostUsd?: number }
}

type RuntimeEvent =
  | { kind: "text"; delta: string }
  | { kind: "tool-call"; id: string; name: string }
  | { kind: "tool-result"; id: string; ok: boolean; errorCode?: string }
  | { kind: "usage"; delta: UsageDelta }
  | { kind: "error"; code: RuntimeErrorCode; message: string }
  | { kind: "end"; structured?: unknown }
```

`NeutralMessage` preserva papéis, ordem e origem do conteúdo para o motor reconstruir o contexto. `ScopedTools` expõe as descrições, esquemas e a execução só das ferramentas permitidas naquele papel. As notificações de ferramenta servem para acompanhar a execução. O despacho que já validou e executou a chamada emite um par de eventos correlacionado por ID, evitando reexecutar operações ou contar duas vezes o que o CLI também notifica. O resultado que volta ao modelo segue pelo transporte da ferramenta. Argumentos e resultados brutos ficam no caminho da chamada.

O adaptador normaliza texto incremental e mensagens finais, deduplica uso cumulativo e emite um único terminal, `end` ou `error`. O sinal fecha o fluxo, revoga ferramentas e encerra os subprocessos que o adaptador abriu. O agente traduz erros para os códigos já usados pelo app e aplica prazo e limite de rodadas. O uso registra valores ausentes como desconhecidos, distingue entrada total de entrada em cache e guarda criação de cache quando o motor a informa. Um teto em dólares depende de uma forma confiável de impor o limite. Se for exigido e o motor só informar custo estimado ao final, a execução fica indisponível para aquele fluxo.

Em autoria e correção, o adaptador pede saída no esquema suportado e entrega o resultado como `unknown`. O agente valida com os mesmos esquemas Zod do core antes de gravar. Recusa, truncamento e JSON inválido viram erro explícito ou passam pelo único reparo já permitido no fluxo. O adaptador traduz detalhes do provedor de volta para esse contrato. No Claude, estado e retomada de sessão do SDK, configuração de esforço e pensamento, escolha por tarefa, configuração MCP e coleta de métricas ficam encapsulados. [Referência do Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/typescript)

### Ferramentas locais e autorização por rodada

O Claude reaproveita inicialmente o MCP em processo do SDK. O servidor local do tino hospeda a rota MCP Streamable HTTP em `127.0.0.1`, no mesmo processo que possui o cofre e a fila `serialize`. A rota valida `Host` e `Origin` e exige um token de rodada em `Authorization` para toda requisição, inclusive descoberta e encerramento. O servidor gera um token aleatório e revogável e o associa em memória ao `ToolContext` do turno, cofre, papel, prazo e conjunto autorizado. Cada rodada começa com seus próprios contadores. O token fica disponível só ao adaptador ou lançador local autorizado por canal reservado e nunca entra em prompt, JSON de configuração, argumentos de linha de comando ou logs. ID de sessão MCP organiza o transporte. O token é que identifica e autoriza o contexto. Cancelamento, fim ou expiração encerram o acesso. O contexto de uma rodada fica indisponível para qualquer outra. Isso protege a rota contra chamadas soltas da rede e do navegador. Dentro da mesma conta do sistema, um processo que consiga ler a memória do servidor ou do filho segue fora dessa garantia. [ADR 0009](0009-protocolo-local.md) · [Transporte MCP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)

O servidor reaproveita `defineTool` e valida cada chamada contra a lista do contexto. Qualquer destino vem do cofre associado no servidor. A ferramenta faz a autorização e as etapas de ler, conferir conflito e gravar usando a única fila `serialize` já compartilhada pelo app. Segura a fila só na seção de gravação, com nova conferência da autorização antes da escrita. O despachante evita abrir uma segunda fila e evita prender a fila enquanto espera o motor, outra ferramenta ou uma leitura de rede. Em caso de interrupção depois de gravar, a repetição consulta o estado em vez de gravar de novo.

O Claude Desktop chama um lançador tino por `stdio`. O lançador é cliente do MCP HTTP local, encaminha JSON-RPC e escreve diagnósticos em `stderr`. Quando o app estiver fechado, pode iniciar o mesmo servidor local em modo MCP, esperando que fique pronto e usando o mesmo mecanismo de posse do cofre de um servidor já aberto. A entrega precisa provar uma única instância escritora por cofre e um canal local de credenciamento restrito ao usuário. O servidor concede ao lançador escopos explícitos e curtos para cada rodada ou chamada externa. O modo padrão dá só leitura. Autoria externa pede habilitação e confirmação da operação e do destino. A escolha de um cliente externo implica que o conteúdo devolvido pode ser enviado ao provedor configurado nesse cliente. Este desenho substitui a opção de duas composições independentes do estudo anterior e mantém os limites de acesso, escrita e aprovação dele. [Estudo do MCP local](../superpowers/specs/2026-12-11-mcp-local-design.md) · [Claude Desktop com stdio](https://py.sdk.modelcontextprotocol.io/get-started/real-host/)

### Candidatos a segundo motor

| Candidato | Autenticação e custo | Ferramentas | Saída estruturada | Streaming |
| --- | --- | --- | --- | --- |
| Codex CLI | Login próprio da assinatura ChatGPT e seus limites. A autenticação por chave tem cobrança por uso e fica fora do piloto de assinatura. | MCP Streamable HTTP com token vindo do ambiente reservado do filho. O piloto precisa provar a lista de ferramentas e o isolamento do processo no Windows. | `codex exec` aceita JSON Schema na saída final. Todo resultado ainda passa por Zod. | JSONL de eventos do `exec`. Medir se o texto chega em deltas ou em mensagens completas no modo escolhido. |
| OpenCode | Credencial do provedor configurado. Custo, cota e disponibilidade variam por conta, modelo e provedor. | MCP local ou Streamable HTTP com cabeçalhos. Fixar versão e perfil e provar que ferramentas e plugins extras ficam fora. | O esquema existia na API legada. A API nova requer teste específico antes de habilitar autoria ou corretor. | `opencode run --format json` emite JSON por linha. API e SDK também oferecem eventos. |
| API OpenAI Responses | Chave do projeto, cobrança por uso separada da assinatura ChatGPT. | Chamadas de funções vão ao adaptador local, que traduz para o despacho MCP com o contexto da rodada. O MCP remoto gerenciado exige alcance remoto ou túnel e fica fora do desenho. | Structured Outputs com o subconjunto suportado de JSON Schema, seguido de validação Zod. | SSE com eventos de texto, chamadas e fim. O tino controla o ciclo de chamada e entrega do resultado local. |

- **Codex CLI.** O piloto aprovado testa reaproveitamento da assinatura e da rota MCP local. Ele mede login, consumo real do plano, tempo até a primeira resposta, segmentação dos eventos, cancelamento e isolamento. [Autenticação](https://learn.chatgpt.com/docs/auth) · [CLI não interativo](https://learn.chatgpt.com/docs/non-interactive-mode) · [MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)
- **OpenCode.** Alternativa para experimentar mais provedores. A versão escolhida precisa comprovar saída estruturada e política de ferramentas antes de ampliar seu papel. [Provedores](https://opencode.ai/docs/providers) · [CLI](https://opencode.ai/docs/cli/commands) · [MCP](https://opencode.ai/docs/mcp-servers) · [API](https://opencode.ai/docs/build/api) · [Saída estruturada na API nova](https://github.com/anomalyco/opencode/issues/65530)
- **OpenAI Responses.** Alternativa quando Pablo aprovar cobrança de API e o controle direto do ciclo for necessário. O adaptador mantém o cofre atrás da fronteira local. [Cobrança](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform) · [Chamadas de funções](https://developers.openai.com/api/docs/guides/function-calling) · [MCP gerenciado](https://developers.openai.com/api/docs/guides/tools-connectors-mcp) · [Saída estruturada](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses) · [Streaming](https://developers.openai.com/api/docs/guides/streaming-responses)

### Segredos, economia e baseline

Cada adaptador tem sua própria política de credenciais. O Claude mantém a limpeza de `ANTHROPIC_*` e `CLAUDE_CODE_*`, os limites atuais e o login do Claude Code. O piloto Codex usa um perfil controlado, com login local explícito e sem chaves de API herdadas. O OpenCode fica restrito a um provedor aprovado e configuração controlada. A chave da Responses só entra no processo que faz a chamada e vem do armazenamento de segredos quando o modo pago for autorizado. O cofre, prompts, telemetria e respostas da UI não carregam credenciais. A detecção de credencial inesperada bloqueia a rodada e explica como corrigir a configuração.

As reduções no conteúdo enviado, como resumos de histórico e trechos de ferramenta, podem ser reaproveitadas pelo agente após verificar paridade. Pontos de cache, esforço, apresentação do pensamento, descoberta adiada pelo SDK e perfil de modelo por tarefa pertencem ao adaptador Claude nas versões que os adotarem. Outros motores ficam com seus próprios mecanismos. O cache de prefixo da Responses, por exemplo, tem regras e medição próprias. Comparar custo medido e cota separadamente. O [estudo de economia](../superpowers/specs/2026-12-10-economia-tokens.md) descreve as técnicas existentes. [Cache da OpenAI](https://developers.openai.com/api/docs/guides/prompt-caching)

Compartilhar casos e critérios de qualidade quando aplicáveis. Cada baseline identifica adaptador, versão do motor, modelo, configuração, ferramentas, prompts e impressão digital dos casos. Avaliar cada baseline contra seu próprio histórico e aplicar os mesmos critérios críticos de segurança, qualidade e paridade operacional para ampliar o piloto. Registrar custo de API quando houver, consumo da assinatura quando observável, entrada, saída, cache informado, latência e chamadas de ferramenta. Métricas ausentes ficam explícitas. Testes de contrato com eventos gravados e motor fake rodam sem rede. Rodada com modelo depende de autorização. [ADR 0010](0010-avaliacao-do-orientador.md)

### Fases e critérios de saída

| Fase | Entrega | Critério de saída |
| --- | --- | --- |
| 1. ADR | Proposta da porta, fronteira MCP, comparação e escolha do piloto. | Pablo confirma o desenho, a ordem, o modo de cobrança e os limites do piloto. |
| 2. Porta e Claude | Card 203 depois do pacote de economia. Isolar o SDK atrás da porta e ligar o adaptador Claude à composição atual. | Testes com adaptador fake e eventos gravados conferem texto, eventos de ferramenta, cancelamento, falhas, saída validada e uso sem contagem dupla. O Claude mantém política de login, permissões e resultados críticos. O verify passa. |
| 3. Segundo motor só no chat | Piloto local opt-in, rota MCP autenticada, lista de ferramentas do chat restrita e lançador stdio em leitura. Sessão do dia, entrevista e papéis estruturados seguem pelo Claude. | Testes com cofre fictício provam token ausente, vencido e de outra rodada rejeitados, cancelamento e escrita serializada. O piloto confirma que a versão escolhida bloqueia ferramentas nativas e leituras fora das permitidas, respeita login e orçamento, e passa os casos críticos de chat. |
| 4. Autor, corretor e tela | Habilitar por papel depois de validar esquema, reparo e gravação. Mostrar motor, login, modo de cobrança e falhas na tela. | Baselines por motor aprovadas para os papéis ativados. Testes cobrem recusa/truncamento, uma tentativa de reparo, conflito de escrita, reserva em indisponibilidade e regressões de segurança. A tela distingue conta, custo e estado de cada motor. O Claude continua como padrão enquanto a troca padrão não for decidida. |

### Riscos e emenda ao ADR 0003

- Um CLI de programação pode habilitar shell, leitura de arquivos, rede ou configurações de projeto. Exigir ambiente controlado e testável, diretório sem dados do aluno e permissões restritas. Se houver ferramenta extra ou isolamento insuficiente, o piloto fica sem acesso ao cofre.
- Tokens do MCP exigem ciclo de vida e escopo estritos. Exercitar renovação, chamadas tardias, concorrência com o próprio app e duplo lançamento. Um motor que não aceite a credencial pela conexão local fica fora até existir transporte compatível.
- O histórico normalizado pode perder informação, o streaming pode ter granularidade diferente e a saída estruturada pode rejeitar parte do esquema. Medir com casos representativos com dados fictícios e manter o segundo motor restrito ao chat até confirmar os contratos.
- Cota da assinatura e custo faturado por API são conceitos diferentes. Mostrar estimativas como estimativas, conservar os limites por papel e exigir escolha de cobrança explícita.

Se aceito, este ADR emenda a obrigatoriedade de um único SDK no [ADR 0003](0003-agente-pela-assinatura.md). A política de assinatura Claude segue como padrão. Cada motor opcional precisa de autenticação explícita, isolamento e testes equivalentes. A opção de API cobrada exige autorização própria. O token só é exigido na nova rota MCP e complementa as guardas do [ADR 0009](0009-protocolo-local.md). Sem implantação, mudança de prompt ou execução de eval neste PR.
