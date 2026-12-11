# Lançador MCP de leitura para o Claude Desktop

O lançador troca mensagens MCP pela entrada e saída do processo (stdio) e encaminha as chamadas de leitura ao servidor local do Tino. Ele fica desligado por padrão e aceita apenas uma rodada autenticada em `127.0.0.1`.

## Configuração do lançador

1. Em um checkout do Tino com as dependências instaladas e Node 24.15 ou superior, anote os caminhos absolutos para o executável do Node e para `packages/server/src/mcp/stdio.ts`.
2. No Windows, a configuração local do Claude Desktop fica em `%APPDATA%\Claude\claude_desktop_config.json`. Acrescente a entrada abaixo a `mcpServers`, preservando as demais entradas. Troque os caminhos dos exemplos pelos seus.
3. O processo pai precisa receber a URL e a credencial temporária da mesma rodada e repassá-las no ambiente do lançador. A entrada abaixo configura apenas o comando e a opção de ligar. A emissão para uso no Claude Desktop está no card 213. Por enquanto, o teste automatizado faz essa etapa com um cofre fictício.

```json
{
  "mcpServers": {
    "tino-leitura": {
      "command": "C:\\caminho\\node.exe",
      "args": ["C:\\caminho\\tino\\packages\\server\\src\\mcp\\stdio.ts"],
      "env": {
        "TINO_MCP_STDIO": "1"
      }
    }
  }
}
```

O ambiente repassado pelo processo pai contém `TINO_MCP_ROUND_URL` no formato `http://127.0.0.1:PORTA/mcp/ID-DA-RODADA` e `TINO_MCP_ROUND_TOKEN`. Guarde a credencial apenas em memória e no ambiente do processo da rodada. Deixe o JSON livre de credenciais. O lançador requer conexão local direta e recusa o modo proxy do Node. Sem a credencial, com uma rodada encerrada ou com o servidor desligado, as ferramentas ficam indisponíveis.

O teste em `packages/server/src/mcp/stdio.test.ts` abre uma rodada fictícia, inicia o lançador e confere a lista e uma leitura ponta a ponta, sem chamar o Claude.

[Configuração local do Claude Desktop](https://py.sdk.modelcontextprotocol.io/get-started/real-host/) · [Transportes MCP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
