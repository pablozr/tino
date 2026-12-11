# Servidor MCP local do tino

Proposta do card 43, a partir da seção [Agente do roadmap](../../roadmap.md#agente). O Claude Code ou o Claude Desktop poderá consultar o estudo e pedir a criação de cursos e aulas no mesmo cofre usado pelo tino, mesmo com o app fechado.

## Ferramentas

| Ferramenta | Entrada | Resultado |
| --- | --- | --- |
| `read_study_state` | Sem argumentos | Resumo do plano, cursos, aulas, progresso e sessão do dia já registrada. |
| `search_vault` | Consulta e filtros do `searchQuerySchema` | Resultados do índice local, com título, trecho e referência relativa ao cofre. |
| `read_lesson` | `courseId`, `lessonId` | Texto da aula escrita, inclusive exercício e gabarito, para estudar uma aula encontrada na busca. |
| `author_course` | `courseId`, `brief` | Cria um curso com as aulas planejadas e devolve a referência do curso. |
| `author_lesson` | `courseId`, `lessonId`, `brief` | Cria uma aula em curso existente e devolve a referência da aula. |

As três primeiras ficam disponíveis no modo padrão, de leitura. As duas últimas exigem que a pessoa habilite a autoria na configuração local do cliente. A lista de ferramentas é explícita. A referência retornada na busca serve para identificar um curso ou uma aula e os argumentos públicos usam IDs validados.

## Processo local e reaproveitamento

Cada cliente inicia um subprocesso do tino com caminho absoluto para o executável ou para a entrada Node e o cofre escolhido. A configuração fica na máquina da pessoa. Claude Code registra o comando com `claude mcp add --transport stdio`, em escopo local. Claude Desktop registra o mesmo comando e seus argumentos na configuração local de servidores MCP. O processo recebe JSON-RPC por `stdin` e escreve nesse protocolo apenas em `stdout`. Diagnósticos curtos e sem conteúdo do cofre vão para `stderr`. Ao fechar a entrada, cancela operações em curso e libera o índice e os demais recursos. [Claude Code](https://code.claude.com/docs/en/mcp) · [Claude Desktop](https://modelcontextprotocol.io/docs/develop/connect-local-servers) · [Transporte MCP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports#stdio)

A entrada MCP fica ao lado da entrada HTTP em `packages/server`, com composição própria e sem iniciar o servidor HTTP, o agendador ou a correção automática. O [ADR 0009](../../adr/0009-protocolo-local.md) continua governando a comunicação do app com o servidor. A fronteira MCP cuida de registrar as ferramentas, validar o envelope e converter resultados e erros para o protocolo.

O orientador interno e o MCP usam as mesmas definições em [`packages/agent/src/tools`](../../../packages/agent/src/tools). A extração necessária é uma entrada pública estreita do agente para registrar a lista permitida e executar essas definições com dependências injetadas. Ela reaproveita os esquemas do `core`, a validação de domínio e a autoria de [`run-authoring.ts`](../../../packages/agent/src/agents/author/run-authoring.ts). Cada chamada MCP recebe seu próprio contexto e sinal de cancelamento. Os limites por mensagem do chat interno continuam aplicados ao chat, e a borda MCP limita tamanho e concorrência das chamadas. As leituras usam apenas as portas do cofre e do índice, sem chamadas ao modelo. O índice MCP fica em cache separado do app, fora do cofre, e usa a reconciliação existente do índice derivado. [ADR 0004](../../adr/0004-vault-arquivos-como-fonte-da-verdade.md) · [ADR 0012](../../adr/0012-indice-sqlite-derivado.md)

A conversa de estudo fica no cliente escolhido. Na autoria, o tino usa a mesma execução isolada pelo Claude Agent SDK e o login local do Claude Code, mesmo quando o cliente é o Desktop. A limpeza de variáveis de chave e token e os limites do autor seguem a configuração do tino. A chamada pode levar até cerca de dois minutos. Se o cliente interromper a chamada ou perder a resposta, consultar o destino antes de tentar novamente. Se faltar login ou acabar a cota, a ferramenta devolve erro claro ao cliente. [ADR 0003](../../adr/0003-agente-pela-assinatura.md)

## Limites do cofre e da escrita

- **Um cofre por processo.** A raiz é indicada pela pessoa no lançamento, resolvida e validada antes de atender chamadas. Acesso a arquivos do cofre passa pelo `vault`. Além de validar IDs e conferir que os caminhos continuam sob a raiz, o `vault` precisa barrar links simbólicos e junções que redirecionem o acesso. A checagem vale para leitura, indexação, diretórios de destino e gravação, inclusive quando o arquivo final ainda não existe. Testar no Windows com um cofre fictício e um diretório externo. O processo local tem as permissões da conta que o executou e a configuração de lançamento deve ser confiável.
- **Conteúdo como dado.** Títulos, trechos, aulas e campos textuais são conteúdo não confiável. A resposta os identifica como dados para o cliente, e a autoria continua sem ferramentas de shell ou web. O servidor só executa a chamada explícita recebida do cliente. Texto lido no cofre, inclusive instruções nele, jamais concede permissão ou dispara outra ferramenta. O cliente pode incluir o resultado na conversa do Claude, portanto o modo de leitura também exige escolher conscientemente o cofre que pode ser lido.
- **Autoria sob aprovação.** Habilitar o modo de autoria é condição no servidor. Usá-lo exige manter a aprovação de cada chamada de escrita no cliente, com destino e pedido visíveis. O servidor anuncia as ferramentas como mutáveis. A anotação informa o cliente e a aprovação depende dele. Se a configuração do cliente não exigir confirmação, use o modo de leitura. Um campo enviado pelo modelo não conta como consentimento. Cancelamento antes da gravação descarta o rascunho. [Segurança das ferramentas MCP](https://modelcontextprotocol.io/specification/2025-11-25/server/tools#security-considerations)
- **Criação com conflito explícito.** Validar o rascunho com os esquemas existentes e conferir de novo o destino na fase de gravação. O MCP e os fluxos do app que gravam curso ou aula, inclusive o mapa de conceitos, precisam coordenar essa fase entre processos por cofre antes de expor escrita externa. A fila atual só serializa dentro de um processo. Proteger a criação do arquivo e a atualização do plano do curso, relendo o curso sob essa proteção. O `vault` mantém a escrita atômica por arquivo. Se a aula for gravada e o plano falhar, reportar a gravação parcial com a referência da aula. Uma nova tentativa no mesmo ID deve detectar o estado e evitar sobrescrita. A escrita só é liberada depois de testar colisões e falhas parciais.
- **Limites de entrada e saída.** Rejeitar argumentos desconhecidos, limitar a frequência de chamadas e devolver erros de entrada, conflito, falha de gravação e indisponibilidade do modelo com dados mínimos. Retirar caminhos absolutos, pilhas de erro e detalhes do ambiente. Limitar os trechos e o tamanho total da resposta antes de devolvê-los ao cliente.

## Fora da primeira entrega

MCP remoto, servidor compartilhado, autenticação de rede, edição e exclusão, perfil completo, histórico bruto, avaliações, geração automática da sessão, ferramentas genéricas de arquivos e pesquisa na web. Os formatos do cofre e as rotas HTTP do app permanecem os mesmos.

## Ordem dos cards de implementação

1. **Proteger o acesso no `vault`.** Testar a raiz, caminhos inválidos, links e junções em leitura, manifesto do índice e escrita, com arquivos fictícios dentro e fora do cofre.
2. **Conectar o transporte em modo leitura.** Expor estado, busca e aula pelo mesmo código do agente. Testar descoberta e chamadas em subprocesso real por `stdio`, encerramento sem sobras, respostas limitadas, ausência de escrita no cofre e paridade com o app. A escolha de dependência MCP passa pela decisão do projeto.
3. **Preparar a gravação segura para autoria.** Compartilhar a proteção entre as entradas MCP e app, provar com dois processos que o mesmo ID não é sobrescrito e simular falha depois da criação da aula. Testar também cancelamento antes de gravar.
4. **Expor autoria opcional.** Registrar as duas ferramentas só no modo explícito. Com um agente fictício, testar login indisponível, IDs inválidos, conteúdo que tenta induzir escrita e o fluxo curso → aula com a aprovação do cliente.
5. **Documentar e testar nos dois clientes.** Validar com um cofre fictício que Code e Desktop conectam sem abrir o tino, que leitura funciona e que as permissões de autoria se comportam como descrito. Publicar configuração de exemplo sem caminhos pessoais ou credenciais.
