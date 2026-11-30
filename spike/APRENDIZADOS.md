# Aprendizados do spike (parcial: casca Rust bloqueada)

## Resultado do criterio de pronto
Parcial. O agente Node com SDK + assinatura Max funciona em streaming (verificado por curl). A casca Tauri nao compilou: o Windows (Controle de Aplicativo / Smart App Control, erro 4551) bloqueia a execucao dos `build-script-build.exe` de crates (typeid, web_atoms) em `src-tauri\target\release\build\`. Itens de bandeja, supervisao pela casca, release e memoria: pendente.

## Autenticacao
- `apiKeySource` no `init`: `"none"` (assinatura/OAuth). Tipo `ApiKeySource` nos .d.ts: 'ANTHROPIC_API_KEY' | 'apiKeyHelper' | '/login managed key' | 'none' | 'user' | 'project' | 'org' | 'temporary' | 'oauth'.
- `claude auth status --text`: "Login method: Claude Max account" (informado no plano).
- Consumo no plano (claude.ai > Configuracoes > Uso) vs Console: pendente: verificacao manual (conferir se o uso aparece em Uso e nao no Console).
- `total_cost_usd`: ~0.0154 (frio) e ~0.0067 (quente) por mensagem curta; e estimativa, nao cobranca.
- Teste com `ANTHROPIC_API_KEY=sk-fake` no ambiente do node: aviso "!!! ATENCAO ... removida do agente" aparece no stderr, `/health` mostra `apiKeyWasSet:true`, `apiKeySource` continua `"none"` e a resposta vem normalmente pela assinatura (a chave e removida do `env` do SDK).

## Plano B
Usado direto (node do PATH, sem pkg/externalBin). Passo 9 (pkg): nao feito. O SDK usa `.exe` nativo em `node_modules\@anthropic-ai\claude-agent-sdk-win32-x64` (presente, nao foi preciso `pathToClaudeCodeExecutable`).

## Ambiente herdado
Iniciado de dentro do Claude Code, o `server.ts` removeu `ANTHROPIC_*`/`CLAUDE_CODE_*` do `env` passado ao SDK e a autenticacao funcionou. Prova definitiva pelo Explorer: pendente: verificacao manual.

## Supervisao
- Node encerra ao fechar o stdin: verificado (processo saiu em <2 s). Importante: um `node server.ts` com stdin nulo/fechado (ex.: `Start-Process` sem redirecionar) sai imediatamente; a casca precisa manter o pipe aberto (e o faz).
- "Sair", `Stop-Process -Name study-spike -Force`, claude.exe orfao, porta ocupada (codigo ja loga "porta ocupada" e sai com 1; nao exercitado): pendente (depende da casca).

## Latencia (curl, node iniciado fora da casca)
- Frio: init ~3,4 s, primeiro delta ~4,4 s, total ~5,2 s (`duration_ms` do result 1891; request completa 5815 ms).
- Quente (2a chamada, outro processo node): init ~0,9 s, total ~3 s (request 3668 ms). Cada `query()` inicia um subprocesso claude (custo de ~1-3 s).
- Medicao na UI (tempo ate primeiro delta em `performance.now()`): pendente.

## Memoria
`medir-memoria.ps1` escrito, nao executado (sem exe). Pendente: rodar com release ocioso (2 min), janela aberta e durante resposta.

## Atalho global e autostart
Atalho global (Passo 8): nao feito, adiado para Fase 1 (casca nao compila). Autostart: fora de escopo, Fase 1.

## Atritos e recomendacoes
- Bloqueio de Controle de Aplicativo (erro 4551) em build scripts do cargo: impede qualquer build Rust com crates que tenham build.rs dentro da pasta do projeto. Opcoes (decisao do Pablo, nao aplicadas): permitir o diretorio de build/assinar, ou apontar `CARGO_TARGET_DIR` para um local permitido, ou ajustar a politica.
- `curl.exe -d '{\"message\":...}'` no PowerShell 5.1 quebra o JSON (400 silencioso); usar `-d "@arquivo.json"`.
- `tools: []` e `env` aceitos pelo SDK 0.3.332 sem erro; `env` substitui o ambiente inteiro.
- Fase 1: sessao persistente (prompt AsyncIterable) para evitar o custo de subprocesso por mensagem; Job Object para matar a arvore.

## Casca Electron
Pasta `spike\electron-shell\` (main.js sem build, Electron 45.5.0). Esquema `app://study` serve `study-spike\dist`; `app://study` foi adicionado a `ALLOWED_ORIGINS` no `server.ts`; tambem foi adicionada a variavel `SPIKE_NO_STDIN_EXIT=1` (nao sair no fim do stdin, usada so na variante B).

- **Assinatura do exe**: `Get-AuthenticodeSignature electron.exe` -> Status `NotSigned`, sem SignerCertificate (o Electron oficial vem sem assinatura).
- **Smart App Control**: `VerifiedAndReputablePolicyState = 1` (ligado/enforcement). Mesmo assim o `electron.exe` e o `node` do PATH rodaram normalmente, sem bloqueio.
- **Eventos CodeIntegrity (3077/3033)**: nenhum evento novo desde o inicio dos testes (os unicos eram das 00:05, do build Tauri anterior).
- **Autoteste (variante A, `node` do PATH)**: `/health` ok; de dentro de `app://study`, `POST /chat` -> HTTP 200, `init apiKeySource=none model=claude-fable-5-2`, `result is_error=false duration_ms=793`; janela `isVisible=false` o tempo todo. CORS da origem `app://study` passou.
- **Variante B (`utilityProcess.fork` direto de `agent\server.ts`)**: funcionou sem esbuild (Node embutido v24.22.3 le `.ts`). Autoteste identico: HTTP 200, `is_error=false`. Ao sair a casca chama `kill()` do utilityProcess (filho saiu em ~107 ms).
- **Memoria (soma da arvore, MB; script `electron-shell\medir-memoria.ps1 -RootPid <pid>`)**:

| Cenario | Processos | WorkingSet | Private |
|---|---|---|---|
| A: escondido, 2 min parado | 5 | 387,6 | 190,2 |
| A: janela aberta (parado) | 5 | 393,0 | 196,9 |
| A: durante resposta (pico) | 7 | ~600 (653 no 1o pico) | ~650 (668 no 1o pico) |
| B: escondido, 2 min parado | 5 | 389,1 | 194,0 |
| B: durante resposta (pico) | 7 | ~616 | ~668 |

  Parado: renderer ~90, main ~100, GPU ~70, utility de rede ~49, servidor ~80 (A: node; B: utilityProcess). Os 2 processos extras durante o chat sao o subprocesso do SDK/Claude Code (+~210 MB), que some ao fim da resposta. A e B praticamente iguais.
- **Ao sair** (`app.quit()` -> `before-quit`): stdin do filho fechado (A) ou `kill()` (B); filho saiu em ~107 ms nos dois, sem taskkill necessario, sem processo restante e porta 47821 livre. O caminho de taskkill (>2 s) nao foi exercitado.
- **Nao verificado (manual)**: ver o icone na bandeja, clicar nele abrir a janela, menu "Abrir"/"Sair" (testei "Sair" apenas via `app.quit()` por `SPIKE_AUTOQUIT_MS`), fechar a janela (X) apenas esconder, segunda instancia trazer a janela, aparencia da UI na janela.
- Variaveis de teste: `SPIKE_SELFTEST=1`, `SPIKE_SHOW=1`, `SPIKE_SERVER=utility|node`, `SPIKE_SELFTEST_DELAY_MS`, `SPIKE_PROMPT`, `SPIKE_AUTOQUIT_MS`. Observacao: o `npm install` nao baixou o binario do Electron (dist ausente); foi preciso `node node_modules\electron\install.js`.
