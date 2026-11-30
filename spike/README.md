# Spike descartavel: casca Tauri + agente Node

Prototipo para validar: casca Tauri 2 escondida na bandeja, processo Node
(`agent/server.ts`) iniciado e encerrado pela casca, e Claude Agent SDK
autenticado pela assinatura Max respondendo em streaming (HTTP local 127.0.0.1:47821, NDJSON).

- Dev: `cd agent; npm install` e depois `cd study-spike; npm install; npm run tauri dev`
- Release: `cd study-spike; npm run tauri build -- --no-bundle` e abrir `src-tauri\target\release\study-spike.exe`
- Memoria: `powershell -ExecutionPolicy Bypass -File medir-memoria.ps1`
- Descartavel: caminhos fixos em tempo de compilacao, sem instalador. Aprendizados em `APRENDIZADOS.md`.
