# Como publicar uma versão do Tino para Windows

Este é o único roteiro para preparar, ensaiar e publicar a próxima versão. A `v0.1.0` já foi publicada; o registro dela e o que fazer quando a publicação falha estão em [Release v0 do Tino](release-v0.md). As regras de commits, changelog e número de versão ficam em [Como contribuir › Releases](../CONTRIBUTING.md#releases), e o contrato do pacote Windows no [ADR 0015](adr/0015-empacotamento-windows.md).

> **A versão nova e a tag dependem do ok de Pablo.** A prévia só propõe o número; o ensaio mostra que ele funciona, e a tag só é criada depois do ok dele. Ninguém cria tag nem publica release sem essa autorização. Um push para a `main` não publica nada; o workflow de release só roda por envio de tag ou por execução manual, e a execução manual nunca chega ao job `publish`.

## 1. Prévia

1. Na `main` atualizada, veja o número que o git-cliff propõe a partir dos Conventional Commits desde a última tag:

   ```sh
   git fetch origin --tags
   npx --yes git-cliff@2.14.2 --bumped-version
   ```

2. Confira as notas públicas em português que serão geradas a partir dos PRs de `feat`, `fix`, `perf` e `revert`:

   ```sh
   node scripts/release-notes.ts --pt-br --ref HEAD
   ```

Se um assunto precisar de uma descrição mais específica, ajuste o script de notas num PR antes de seguir. O git-cliff propõe o número; quem decide a versão é Pablo.

## 2. PR de release

1. Numa branch criada a partir da `main` atualizada, gere o `CHANGELOG.md` e atualize a versão do desktop para o número proposto na prévia, sem o `v`:

   ```sh
   npx --yes git-cliff@2.14.2 --bump -o CHANGELOG.md
   npm version <X.Y.Z> -w @tino/desktop --no-git-tag-version --allow-same-version
   ```

2. Confira que `apps/desktop/package.json` está em `<X.Y.Z>`, rode `npm run verify` e abra o PR com o título `chore(release): vX.Y.Z`. Aguarde a revisão e o merge. [Fluxo de contribuição](../CONTRIBUTING.md#releases).

O PR de release não cria tag nem publica nada.

## 3. Ensaio manual na `main`

1. Depois do merge, em **Actions → release → Run workflow**, selecione a `main`. A execução manual roda a prévia, o empacotamento e o `release-assets`, e não cria tag nem release.
2. Na execução, confira o resumo do job `preview` com a versão e as notas; os artefatos `tino-windows-installer` (instalador `.exe`, `.exe.blockmap` e `latest.yml`) e `tino-windows-zip` (zip portátil) do job `windows-installer`; e o job `release-assets`, que gera as notas, gera e confere o `SHA256SUMS.txt` com os arquivos reais e guarda o artefato `tino-release-files`.
3. Baixe o artefato `tino-release-files` dessa execução. Ele contém `Tino-Setup-X.Y.Z.exe`, `Tino-Setup-X.Y.Z.exe.blockmap`, `latest.yml`, `Tino-X.Y.Z-win.zip`, `SHA256SUMS.txt` e `notes.md`.

## 4. Conferir o instalador antes de publicar

1. Use um Windows 11 x64 limpo e descartável, de preferência uma máquina virtual ou o Windows Sandbox, com dados fictícios e sem apontar para a pasta dos estudos ou para as preferências do perfil real. Siga o [roteiro do instalador](teste-instalador-windows.md).
2. Registre a versão, o commit de origem, o hash SHA-256 e o estado da assinatura do instalador do artefato, além da edição e do build do Windows e do estado do Smart App Control.
3. Instale, abra o Tino e confira se a janela carrega, se o ícone aparece na bandeja e se a tela **Agora** abre. Encerre pela bandeja e abra de novo. Leia uma aula fictícia e desinstale, conferindo que a pasta dos estudos foi preservada. Essas checagens não exigem enviar mensagens ao tutor.
4. Se o Windows bloquear a execução, registre o aviso, o horário e o nome do arquivo afetado, e deixe a publicação pendente. Não desative as políticas do Windows. Veja o [ADR de empacotamento](adr/0015-empacotamento-windows.md).
5. Com o Smart App Control ligado, o instalador é bloqueado. Nesse caso, confira o zip portátil: extraia para uma pasta gravável, abra `Tino.exe` e repita as checagens acima. O zip mantém o `electron.exe` original, por isso o ícone e as propriedades mostram Electron.
6. Revise as notas de `notes.md` e os links que o público vai ver: nome do instalador, requisito de entrar no Claude Code com `claude auth login` para usar o orientador real, aviso de app sem assinatura e link da demonstração com dados fictícios ([demo-cofre-exemplo.md](demo-cofre-exemplo.md)).

## 5. Pedir o ok de Pablo

Leve a decisão para Pablo: versão proposta, commit de release, resultado do ensaio, hash SHA-256 do arquivo ensaiado, bloqueios encontrados e o aviso de assinatura. Ele decide a versão proposta e, se aprovar, a tag é criada. Sem o ok dele, pare aqui: nada público mudou.

## 6. Tag e publicação

1. Com o ok de Pablo, ele cria a tag no commit do merge do PR de release e envia apenas essa tag. O nome tem de ser `vX.Y.Z` e bater com `apps/desktop/package.json` naquele commit:

   ```sh
   git tag vX.Y.Z COMMIT_DO_MERGE
   git push origin vX.Y.Z
   ```

   Não mova nem reenvie uma tag já enviada; não use `--force` nem `git push --tags`.

2. O envio da tag dispara o workflow `release`. O job `windows-installer` gera e ensaia os pacotes; o `release-assets` confere que a tag bate com a versão do pacote, gera as notas em português e confere o `SHA256SUMS.txt`; e o `publish`, único job que escreve e que só roda em envio de tag, cria a release com as notas e anexa os cinco arquivos: o instalador `.exe`, o `.exe.blockmap`, o `latest.yml`, o zip portátil e o `SHA256SUMS.txt`.
3. Se algum job falhar, siga [Quando a publicação falha](release-v0.md#quando-a-publicação-falha), trocando `v0.1.0` pela versão que falhou. Apagar ou recriar tag, apagar uma release publicada ou substituir arquivo depende do ok de Pablo.

## 7. Conferir a publicação

1. Na página da release `vX.Y.Z`, confira as notas e os cinco arquivos da seção **Assets**. Pelo terminal:

   ```sh
   gh release view vX.Y.Z --repo pablozr/tino --json isDraft,isPrerelease,url,assets --jq '{draft: .isDraft, prerelease: .isPrerelease, url: .url, assets: [.assets[].name]}'
   ```

   A release tem de aparecer com `draft: false` e `prerelease: false`; só assim ela é pública e chega ao atualizador do app instalado.

2. Baixe o instalador, o zip e o `SHA256SUMS.txt` dessa release e confira as somas SHA-256 antes de usar os arquivos, como em [Conferir o download](release-v0.md#conferir-o-download). Compare o SHA-256 do instalador publicado com o do artefato ensaiado no passo 4. Se o build da tag tiver gerado outro hash, repita a conferência do instalador com o arquivo publicado: o que vale para o público é o que está na release.
