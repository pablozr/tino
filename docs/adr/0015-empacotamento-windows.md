# 0015 — Empacotamento Windows

- **Status:** Aceito
- **Data:** 2026-11-30
- **Decidido por:** Pablo

## Contexto

O app só rodava a partir do repositório (`npm run desktop`), com o servidor executado como `.ts` direto. Para usar o Tino no dia a dia, ele precisa de um instalador que não dependa do código-fonte nem de `node_modules` do monorepo.

## Decisão

- `npm run dist` gera um instalador com electron-builder: NSIS, x64, por usuário (`oneClick`, `perMachine: false`), em `apps/desktop/out/installer`.
- A pasta instalada é `%LOCALAPPDATA%\Programs\Tino`. No `oneClick` por usuário, o NSIS tira o nome da pasta do nome do pacote (`@tino/desktop` virava `@tinodesktop`), então o `electron-builder.yml` troca só o nome no `package.json` empacotado (`extraMetadata.name: Tino`). O pacote npm continua `@tino/desktop`, e o app em execução usa o `productName` (`userData` em `%APPDATA%\Tino`). Card 286.
- A casca fica no `app.asar`, com `zod` para configuração e `electron-updater` para atualizar o app instalado.
- O servidor vira um bundle ESM único (`vite build --ssr`, `apps/desktop/vite.server.config.mts`), com os prompts `.md` ao lado dele, e vai para `resources/server`, fora do asar: o utilityProcess precisa de um arquivo real e o `claude.exe` não executa de dentro de um asar.
- O Agent SDK entra no bundle e acha o `claude.exe` por `createRequire(import.meta.url)`. Por isso o pacote `@anthropic-ai/claude-agent-sdk-win32-x64` é copiado para `resources/server/node_modules`.
- O web compilado vai para `resources/web`. Dados, índice e logs seguem os padrões de sempre (`Documents/Tino`, `%LOCALAPPDATA%/Tino`), nunca a pasta de instalação.
- Sem assinatura de código: o SmartScreen e o Smart App Control podem bloquear o instalador. Decisão do usuário; o `signExecutable` fica desligado, então nada é assinado. Os recursos do `Tino.exe` (ícone Retoma, versão e nome) são editados com o rcedit, que o electron-builder baixa no primeiro build (pacote winCodeSign, conferido por SHA-256) e guarda no cache. Card 278, decisão do Pablo.
- A release da v0 traz dois artefatos: o instalador NSIS e o zip portátil. O zip existe porque o Smart App Control recusa programas que ele não conhece; nele, o build devolve o `electron.exe` original por cima do binário preparado pelo electron-builder, então o `Tino.exe` tem o hash que o Windows conhece e roda com a proteção ligada. O limite é que o arquivo do zip mostra o ícone e as propriedades do Electron. O instalador mantém o ícone e os metadados do app, mas depende de assinatura para rodar com o Smart App Control ligado.
- O workflow `release` empacota no Windows por acionamento manual ou por tag. O instalador, `latest.yml` e o `.blockmap` ficam no artefato `tino-windows-installer`. O zip fica em `tino-windows-zip`. Na execução por tag, os quatro arquivos acompanham as notas na release.
- Ao abrir e a cada quatro horas, o desktop consulta as releases estáveis do repositório público no GitHub sem token. O app instalado pelo NSIS baixa a atualização em segundo plano. O zip portátil só mostra o aviso com o link da release.
- A atualização pronta é instalada ao escolher **Sair** na bandeja a partir de Configurações ou do Quadro, depois de encerrar o servidor local. A interface pode solicitar a mesma operação com relançamento pela ponte do desktop. Se estiver numa atividade de estudo ou o app tiver uma gravação em andamento, a instalação fica para a próxima saída segura. Fechar a janela continua recolhendo o app para a bandeja.
- O instalador permanece sem assinatura e o manifesto interno fica sem `publisherName`. O `electron-updater` 6.8.12 aceita esse caso e confere o SHA-512 do arquivo pelo manifesto da release. A origem do arquivo depende da release pública no GitHub, sem uma assinatura Authenticode do Tino. [Verificação no código do atualizador](https://github.com/electron-userland/electron-builder/blob/electron-updater%406.8.12/packages/electron-updater/src/NsisUpdater.ts#L100).

## Consequências

- O instalador passa de 250 MB, quase tudo o `claude.exe`.
- A atualização e a desinstalação preservam os estudos no cofre, fora da pasta de instalação. O CI grava dados fictícios em `Documents\Tino` do runner, serve a nova versão em um feed de teste local e confere a abertura do app e o conteúdo dos arquivos após atualizar e desinstalar.
- Trocar de plataforma ou arquitetura exige copiar o pacote nativo correspondente do SDK.
- Mexer na leitura dos prompts em `packages/agent` exige manter os `.md` ao lado do bundle.
- Quem instalou uma versão anterior na pasta `@tinodesktop` continua nela ao atualizar: o instalador reaproveita a pasta gravada no registro (`InstallLocation`). Fica uma pasta só, sem cópia duplicada. Para passar à pasta `Tino`, é preciso desinstalar e instalar de novo; os estudos ficam fora da pasta de instalação e não se perdem. Conferido no runner Windows do CI (card 286).
