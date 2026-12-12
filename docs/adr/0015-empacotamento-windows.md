# 0015 — Empacotamento Windows

- **Status:** Aceito
- **Data:** 2026-11-30
- **Decidido por:** Pablo

## Contexto

O app só rodava a partir do repositório (`npm run desktop`), com o servidor executado como `.ts` direto. Para usar o Tino no dia a dia, ele precisa de um instalador que não dependa do código-fonte nem de `node_modules` do monorepo.

## Decisão

- `npm run dist` gera um instalador com electron-builder: NSIS, x64, por usuário (`oneClick`, `perMachine: false`), em `apps/desktop/out/installer`.
- A casca fica no `app.asar`, com `zod` como única dependência de runtime.
- O servidor vira um bundle ESM único (`vite build --ssr`, `apps/desktop/vite.server.config.mts`), com os prompts `.md` ao lado dele, e vai para `resources/server`, fora do asar: o utilityProcess precisa de um arquivo real e o `claude.exe` não executa de dentro de um asar.
- O Agent SDK entra no bundle e acha o `claude.exe` por `createRequire(import.meta.url)`. Por isso o pacote `@anthropic-ai/claude-agent-sdk-win32-x64` é copiado para `resources/server/node_modules`.
- O web compilado vai para `resources/web`. Dados, índice e logs seguem os padrões de sempre (`Documents/Tino`, `%LOCALAPPDATA%/Tino`), nunca a pasta de instalação.
- Sem assinatura de código: o SmartScreen e o Smart App Control podem bloquear o instalador. Decisão do usuário; o `signExecutable` fica desligado, então nada é assinado. Os recursos do `Tino.exe` (ícone Retoma, versão e nome) são editados com o rcedit, que o electron-builder baixa no primeiro build (pacote winCodeSign, conferido por SHA-256) e guarda no cache. Card 278, decisão do Pablo.
- Desde 2026-12-11, o workflow `release` roda `npm run dist` em `windows-latest` por acionamento manual ou por tag de release. O job guarda o `.exe` como artefato `tino-windows-installer`. Na execução por tag, a publicação só começa após o empacotamento e anexa o instalador à release com as notas da versão.
- A instalação da nova versão continua manual.

## Consequências

- O instalador passa de 250 MB, quase tudo o `claude.exe`.
- Atualizar o app é instalar a nova versão por cima, à mão. A atualização e a desinstalação preservam os arquivos de estudo no cofre, que fica fora da pasta de instalação. O CI instala silenciosamente, grava dados fictícios no local padrão do cofre (`Documents\Tino` na conta temporária do runner Windows), instala uma versão maior, verifica que ela abre e confere o conteúdo dos arquivos após as duas operações.
- Trocar de plataforma ou arquitetura exige copiar o pacote nativo correspondente do SDK.
- Mexer na leitura dos prompts em `packages/agent` exige manter os `.md` ao lado do bundle.
