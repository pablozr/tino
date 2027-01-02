# Lançador MCP de leitura para o Claude Desktop

O lançador encaminha ao servidor local do tino três ferramentas de leitura. O Claude Desktop pode incluir o conteúdo retornado na conversa com o provedor, então escolha o cofre antes de habilitar o acesso.

## Configuração no Windows

1. Use um checkout do tino com as dependências instaladas, Node 24.15 ou superior e o Windows PowerShell da própria máquina. Feche o tino se ele estiver usando a mesma porta.
2. Na raiz do checkout, inicie o servidor de leitura com os caminhos do cofre escolhido e de uma pasta de índice fora dele. O terminal avisa quando a credencial está disponível.

```powershell
node packages/server/src/main.ts --mcp-http --mcp-desktop --port 47821 --data-dir 'C:\caminho\cofre' --index-file 'C:\caminho\cache\tino-desktop.sqlite'
```

3. No Windows, a configuração local do Claude Desktop fica em `%APPDATA%\Claude\claude_desktop_config.json`. Acrescente a entrada abaixo a `mcpServers`, preservando as demais entradas. Ajuste os caminhos e a porta.

```json
{
  "mcpServers": {
    "tino-leitura": {
      "command": "C:\\caminho\\node.exe",
      "args": [
        "C:\\caminho\\tino\\packages\\server\\src\\mcp\\stdio.ts"
      ],
      "env": {
        "TINO_MCP_STDIO": "1",
        "TINO_MCP_DESKTOP_PORT": "47821"
      }
    }
  }
}
```

4. Abra o Claude Desktop na mesma conta do Windows e confira se aparecem `read_study_state`, `read_lesson` e `search_vault`. `read_study_state` devolve também o texto do perfil e do plano. O servidor de leitura não abre a sessão do dia nem atende as rotas de escrita do app.

## Prazo e revogação

A credencial dura até 10 minutos a partir do início da rodada. O Windows protege o token para a conta que iniciou o servidor, usando DPAPI. O lançador recebe a credencial protegida pelo endereço local `127.0.0.1`, abre-a em memória e só então a usa. Na configuração ficam apenas caminhos, porta e a opção de ligar.

O encerramento normal do lançador revoga a rodada. Para revogar imediatamente, pare o servidor com `Ctrl+C`. Se a credencial vencer ou o processo fechar abruptamente, inicie uma nova rodada reiniciando o servidor antes de reabrir o cliente. Outro processo da mesma conta do Windows compartilha essa fronteira de confiança.

Chamadas internas ainda podem receber `TINO_MCP_ROUND_URL` e `TINO_MCP_ROUND_TOKEN` no ambiente do processo pai. O modo de proxy do Node é recusado nos dois caminhos.

No Windows local, `npm run test -w @tino/server` testa a emissão e a abertura da credencial pelo lançador em outro processo. Essa integração fica fora do GitHub Actions, onde o lançador encerrou repetidamente ao obter a credencial. O CI verifica a emissão e a revogação HTTP com um selo fictício, o lançador stdio com credencial temporária de teste e a expiração com DPAPI real no Windows.

[Configuração local do Claude Desktop](https://py.sdk.modelcontextprotocol.io/get-started/real-host/) · [Transportes MCP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) · [Proteção de dados do Windows](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata)
