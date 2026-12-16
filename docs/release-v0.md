# Release v0 do Tino

**Versão publicada: `v0.1.0`.** Foi a primeira tag do `cliff.toml` e corresponde à versão do instalador em `apps/desktop/package.json`. A página publicada é [v0.1.0](https://github.com/pablozr/tino/releases/tag/v0.1.0).

## O que entra

- Instalador Windows x64 por usuário, com o app na bandeja e servidor local.
- Atualização do app instalado pelas releases do GitHub. O zip portátil avisa quando há versão nova.
- Sessão diária em **Hoje**, cursos e aulas, exercícios com rubrica, cartões de revisão e trilha de conceitos.
- Tutor com a conta do Claude Code para conversar, planejar o estudo e criar cursos e aulas. A pasta dos estudos guarda os dados em arquivos locais e o índice de busca pode ser reconstruído.
- O seletor de provedor, modelo e esforço e o piloto Codex continuam experimentais, atrás da flag `enginePicker`, desligada por padrão.

## O que fica fora

- Assinatura de código. O Windows pode avisar ou bloquear a execução do instalador sem assinatura.
- Evidência dos projetos.

## Preparar a versão

1. Confirme que o [workflow do instalador](https://github.com/pablozr/tino/pull/198) entrou na main. O fluxo original do card 37 gera a prévia e publica as notas da tag. O #198 acrescenta o job Windows que gera o instalador e o anexa à release.
2. Em um checkout atualizado da main, confira a versão e as notas sem publicar nada. O git-cliff usa os commits da main, cujas mensagens vêm dos títulos dos PRs após o squash. Entram no changelog `feat`, `fix`, `perf` e `revert`.

   ```sh
   git fetch origin --tags
   npx --yes git-cliff@2.14.2 --bumped-version
   npx --yes git-cliff@2.14.2 --bump --unreleased
   ```

3. Abra o PR de release `chore(release): v0.1.0`, conforme o [fluxo de contribuição](../CONTRIBUTING.md#releases). Gere o `CHANGELOG.md` com `npx --yes git-cliff@2.14.2 --bump -o CHANGELOG.md` e confira que `apps/desktop/package.json` está em `0.1.0`. Rode `npm run verify` e aguarde a revisão e o merge.
4. Em **Actions → release → Run workflow**, selecione a main. Na execução, confira o resumo de versão e notas do job `preview`, os artefatos `tino-windows-installer` e `tino-windows-zip` do job `windows-installer` e o job `release-assets`, que gera as notas, gera e confere `SHA256SUMS.txt` com os arquivos reais e publica o resumo e o artefato `tino-release-files` sem criar tag nem release. Use o instalador para a checagem abaixo antes de publicar.

## Conferir o instalador

- Em um Windows 11 x64 limpo, de preferência uma máquina virtual ou o Windows Sandbox, instale `Tino-Setup-0.1.0.exe`. Use uma área de teste com dados fictícios, sem apontar para a pasta dos estudos ou para as preferências do perfil real.
- Abra o Tino e confira se a janela carrega, se o ícone aparece na bandeja e se a tela **Hoje** abre. Encerre pela bandeja e abra de novo. Essas checagens não exigem enviar mensagens ao tutor.
- Se o Windows bloquear a execução, registre o aviso e deixe a publicação pendente até a conferência do instalador. Veja o [ADR de empacotamento](adr/0015-empacotamento-windows.md).
- Com o Smart App Control ligado, o instalador é bloqueado. Nesse caso, confira o zip portátil: extraia para uma pasta gravável, abra `Tino.exe` e repita as checagens acima.

## Publicar depois da aprovação

1. Pablo confere se o commit de release já está na main e se o número da tag corresponde ao de `apps/desktop/package.json` nesse commit. Ele cria a tag apontando para esse commit e envia apenas essa tag. Substitua `COMMIT_DA_RELEASE` pelo hash conferido.

   ```sh
   git tag v0.1.0 COMMIT_DA_RELEASE
   git push origin v0.1.0
   ```

2. Em **Actions → release**, confira a execução da tag `v0.1.0`. O job `windows-installer` roda `npm run dist` e `npm run dist:zip` e envia o `.exe` e o zip como artefatos. O job `release-assets` confere a versão, gera as notas da tag e gera e confere `SHA256SUMS.txt` com os arquivos reais; o job `publish` só anexa o pacote conferido à release, junto com o instalador, o `latest.yml`, o `.blockmap`, o zip portátil e o `SHA256SUMS.txt`.
3. Na página da release `v0.1.0`, confira as notas, `latest.yml` e o `.blockmap` e baixe o `Tino-Setup-0.1.0.exe`, o `Tino-0.1.0-win.zip` e o `SHA256SUMS.txt` da seção **Assets**. Confira as somas antes de testar a instalação e a abertura no ambiente de teste descrito acima.

## Quando a publicação falha

O caminho acima supõe que tudo deu certo. Quando algo falha, o primeiro passo é descobrir em que ponto a publicação parou, sem refazer nada às cegas. O workflow separa as etapas: `windows-installer` gera os pacotes e roda os ensaios; `release-assets` só lê, confere a versão da tag, gera as notas e o `SHA256SUMS.txt` e guarda o artefato `tino-release-files`; `publish` é o único que escreve e só roda no envio de uma tag. A execução manual nunca chega ao `publish`.

### Onde conferir antes de agir

Troque `RUN_ID` pelo número da execução em **Actions → release** e `v0.1.0` pela tag que falhou.

```sh
gh run view RUN_ID --repo pablozr/tino
gh release view v0.1.0 --repo pablozr/tino --json isDraft,isPrerelease,url,assets --jq '{draft: .isDraft, prerelease: .isPrerelease, url: .url, assets: [.assets[].name]}'
gh release list --repo pablozr/tino --limit 10
```

- Se `gh release view` disser que a release não existe, nenhuma release foi criada para a tag; uma tag sozinha, sem release, não entra no atualizador.
- Se a release existir como **draft**, ela ainda não é pública nem entra no atualizador; só quem tem permissão de escrita a vê.
- Só uma release publicada (`draft: false`), que não seja pré-release, vira a "latest" do GitHub e chega ao app instalado. A API do GitHub escolhe a latest entre as publicadas, não-rascunho e não-pré-release pela data de criação ([Get the latest release](https://docs.github.com/en/rest/releases/releases#get-the-latest-release)).
- O artefato `tino-release-files` da mesma execução é a única cópia verificada dos arquivos daquela publicação. Ele contém `Tino-Setup-0.1.0.exe`, `Tino-Setup-0.1.0.exe.blockmap`, `latest.yml`, `Tino-0.1.0-win.zip`, `SHA256SUMS.txt` e `notes.md`; a release recebe os cinco primeiros. Baixe-o para conferir ou completar sem reconstruir:

  ```sh
  gh run download RUN_ID --repo pablozr/tino -n tino-release-files -D pasta-conferida
  ```

Não misture arquivos de execuções diferentes: um novo build da mesma versão pode não ter os mesmos bytes nem as mesmas somas, e o `latest.yml` precisa bater com o instalador e o `.blockmap` que estão na release.

### 1. Build vermelho na tag

O job `windows-installer` (que aparece como **Build Windows packages**) falhou, ou o `release-assets` falhou depois dele. O `publish` não rodou, então nenhuma release foi criada e o app instalado continua vendo a release estável anterior (na primeira publicação, ainda não há nenhuma).

1. Abra o job vermelho em **Actions → release** e leia o passo que falhou. Os passos de ensaio (`Smoke test packaged Tino`, idiomas do instalador, perfil acentuado, idioma após atualizar, zip portátil e o `Tino.exe` igual ao `electron.exe`) rodam antes de qualquer publicação.
2. Se a falha foi passageira (runner, rede, tempo esgotado em um ensaio), repita só os jobs que falharam na mesma execução: **Re-run failed jobs** na página da execução, ou `gh run rerun RUN_ID --repo pablozr/tino --failed`. A repetição usa a mesma tag, o mesmo commit e os mesmos artefatos dos jobs que já passaram; jobs que não falharam não são refeitos e seus artefatos continuam disponíveis para os novos ([Re-running workflows and jobs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)). Não envie a tag de novo nem crie outra execução para isso.
3. Se a falha é do código, da configuração ou de um ensaio que sempre reprova nesse commit, não tem como consertar a tag já enviada: uma tag aponta para um commit fixo e não deve ser movida nem reenviada. Corrija na main, abra o próximo PR de release com a versão seguinte (por exemplo `v0.1.1`), rode a execução manual e a conferência do instalador, e só então peça a aprovação de Pablo para a tag nova. A tag antiga sem release pode ficar onde está; se for preciso apagá-la, isso é decisão de Pablo.
4. Se o que falhou foi a conferência **Tag must match the desktop version**, a tag não corresponde a `apps/desktop/package.json` no commit apontado. Confira os dois valores antes de qualquer coisa. Corrigir isso exige apagar e recriar a tag (ou publicar outra versão); pare e peça o ok de Pablo antes de apagar a tag. Não use `--force` nem `git push --tags` por cima.

### 2. `gh release create` interrompido com parte dos arquivos

O passo **Create GitHub release** do job `publish` caiu ou foi cancelado no meio. O `gh release create` com anexos não é uma operação atômica: primeiro ele cria uma release em rascunho, depois envia cada arquivo e só no fim publica a release ([manual do gh release create](https://cli.github.com/manual/gh_release_create), seção Immutable Releases). Por isso o resultado pode ser um rascunho com parte dos arquivos, e não uma release pública pela metade.

1. Rode `gh release view v0.1.0 --repo pablozr/tino --json isDraft,assets --jq '{draft: .isDraft, assets: [.assets[].name]}'` e compare com os cinco nomes da release.
2. Se existir um **draft** incompleto: o rascunho não aparece para o público nem para o atualizador. Mantenha a tag, apague apenas o rascunho com `gh release delete v0.1.0 --repo pablozr/tino -y` (sem `--cleanup-tag`, para preservar a tag) e repita só o job `publish` da execução original. Se `gh release view` não encontrar release, não há rascunho para apagar: vá direto para repetir o job `publish` da execução original. Para descobrir o id do job e repeti-lo:

   ```sh
   gh run view RUN_ID --repo pablozr/tino --json jobs --jq '.jobs[] | select(.name == "publish") | .databaseId'
   gh run rerun RUN_ID --repo pablozr/tino --job JOB_ID_DO_PUBLISH
   ```

   O `publish` baixa de novo o mesmo artefato `tino-release-files` da execução e roda o mesmo `gh release create` do workflow. Confira depois se a release saiu publicada com os cinco arquivos. Use `--job` com o `databaseId` do job, não com o número que aparece no endereço da página ([manual do gh run rerun](https://cli.github.com/manual/gh_run_rerun)).
3. Se a release **já foi publicada** mas está sem algum arquivo, ela já pode estar sendo vista por usuários e pelo atualizador. Não apague, não use `--clobber` e não faça upload de outro build. Registre os nomes que faltam, avise Pablo e só mexa com o ok dele. Com o ok, o caminho é completar a partir do mesmo `tino-release-files` já baixado, enviando apenas os arquivos que faltam com `gh release upload v0.1.0 --repo pablozr/tino pasta-conferida/NOME_DO_ARQUIVO` (sem `--clobber`, que apaga o arquivo existente antes de enviar o novo e o perde se o envio falhar), e conferir a lista de assets e o `SHA256SUMS.txt` de novo ([manual do gh release upload](https://cli.github.com/manual/gh_release_upload)).

### 3. Nova execução com release já existente

Só o **Re-run all jobs** de uma execução de tag (evento `push`) refaz o build, o `release-assets` e o `publish`, e tenta `gh release create` de novo; se a tag já tem uma release, esse passo falha porque a release já existe, e ele não substitui nem completa os arquivos da release existente. Já **Run workflow**, mesmo escolhendo a tag, dispara `workflow_dispatch`: roda a prévia, o build e o `release-assets`, mas pula o `publish` (a condição é `github.event_name == 'push'`), então não cria release nem falha por release existente.

1. Se a release existente já está completa e publicada, não há o que reparar: pare. Não rode o workflow nem tente reenviar arquivos. Para conferir sem publicar, use **Actions → release → Run workflow** na main, que roda só prévia, build e `release-assets` e nunca executa o `publish`.
2. Se a execução nova falhou em **Create GitHub release** e a release original está completa, o erro é inofensivo: a release e a tag continuam como estavam. Confira com `gh release view` e descarte a execução nova; ela não serve para consertar nada.
3. Se a release existente é um rascunho incompleto de uma tentativa anterior, trate pelo caso 2: apague o rascunho e repita o `publish` da execução **original**, que tem o artefato conferido daquela publicação. Não use os artefatos da execução nova, mesmo que o commit seja o mesmo.
4. Não apague a tag com `--cleanup-tag` nem com `git push --force` para "destravar" uma execução nova. Apagar tag ou release já publicada depende do ok de Pablo.

### 4. Release com defeito depois de publicada

Primeiro separe texto de binário:

- **Só título, notas ou link errados:** o texto pode ser corrigido sem trocar os arquivos. Gere as notas da tag existente com `node scripts/release-notes.ts --pt-br --ref refs/tags/v0.1.0 --output notas.md`, ajuste o texto e rode `gh release edit v0.1.0 --repo pablozr/tino --notes-file notas.md` (ou edite pela página da release). Se o título estiver errado, use também `--title "v0.1.0"` ([manual do gh release edit](https://cli.github.com/manual/gh_release_edit)). Isso não muda `latest.yml` nem os binários.
- **Binário, instalador, zip ou `latest.yml` com defeito:** não substitua arquivos de uma versão já publicada. O `gh release upload` sem `--clobber` recusa nome repetido e com `--clobber` apaga o original antes de enviar o novo, podendo perdê-lo se o envio falhar ([manual do gh release upload](https://cli.github.com/manual/gh_release_upload)). Além disso, quem já está naquela versão não baixa de novo a mesma versão. O conserto é publicar uma versão mais nova: corrija na main, abra o PR de release de correção (`fix` sobe a patch, por exemplo `v0.1.1`), rode a execução manual, repita a conferência do instalador e peça a Pablo a tag nova. Quem instalou a versão com defeito recebe a correção na próxima checagem de atualização; se o defeito impede o app de abrir, é preciso reinstalar manualmente o instalador novo.
- **Release publicada por engano, ou versão que não deveria ter saído:** não apague nem mova a tag por conta própria. Avise Pablo, registre o que está público e espere o ok dele. Só com o ok ele decide entre apagar a release (`gh release delete v0.1.0 --repo pablozr/tino -y`, sem `--cleanup-tag` se a tag deve ficar), apagar também a tag (`--cleanup-tag`, decisão dele) ou publicar uma versão corrigida. Apagar uma release tira aquela versão do feed, mas não desfaz instalações que já baixaram o app ([como gerenciar releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)).

### Efeito no atualizador automático

O app instalado pelo NSIS consulta as releases estáveis ao abrir e a cada quatro horas, baixa a atualização em segundo plano e só instala ao escolher **Sair** na bandeja a partir de Configurações ou do Quadro. O zip portátil não baixa nem instala: ele só mostra o aviso com o link da release ([ADR 0015](adr/0015-empacotamento-windows.md)).

- Rascunhos e pré-releases não são a release "latest" e não chegam ao app instalado. Uma interrupção do `gh release create` que deixou rascunho não publica atualização para ninguém.
- Sem release publicada (por exemplo, se a release mais recente for apagada) ou com `latest.yml` faltando na release mais recente, a checagem de atualização falha e o app continua aberto com o que já está instalado; ele não instala nada. Com `latest.yml` presente, mas sem o `.exe` ou o `.blockmap` que ele aponta, o download falha e a atualização não fica pronta.
- Uma versão nova publicada depois corrige o feed na checagem seguinte. Apagar a release mais nova faz o GitHub voltar à release estável anterior (ou a nenhuma, se não houver outra publicada); o app não faz downgrade sozinho (`allowDowngrade` fica desligado), então quem já atualizou permanece na versão instalada.
- O `latest.yml` é gerado junto com o instalador e aponta para o `.exe` e o `.blockmap` com o mesmo nome e versão; por isso versão, tag e `apps/desktop/package.json` precisam bater antes de publicar, e os arquivos de execuções diferentes não podem ser misturados ([documentação de auto update do electron-builder](https://www.electron.build/docs/features/auto-update/)).

### Quando pedir o ok de Pablo

Peça o ok antes de qualquer ação que mude o que o público já vê ou a identidade da versão: apagar ou recriar tag, apagar release publicada (e principalmente usar `--cleanup-tag`), reenviar ou substituir arquivo com `--clobber`, publicar de novo uma mesma versão ou decidir publicar uma versão de correção. Repetir um job que falhou na mesma tag, apagar um rascunho que nunca foi publicado e baixar ou conferir artefatos não precisam de novo ok, desde que seja usada a mesma execução e o mesmo `tino-release-files`.

## Conferir o download

1. Na [página oficial de versões](https://github.com/pablozr/tino/releases), baixe `SHA256SUMS.txt` em **Assets** da mesma versão do instalador ou do zip. Abra o texto no Bloco de Notas.
2. Na pasta do download, abra o PowerShell e rode apenas o comando do arquivo que você baixou. Troque o nome do exemplo pelo nome exato do arquivo. Para o zip, faça isso antes de extrair.

   ```powershell
   Get-FileHash -Algorithm SHA256 -LiteralPath '.\Tino-Setup-0.1.0.exe' | Select-Object -ExpandProperty Hash
   Get-FileHash -Algorithm SHA256 -LiteralPath '.\Tino-0.1.0-win.zip' | Select-Object -ExpandProperty Hash
   ```

3. Compare os 64 caracteres com a linha do mesmo arquivo em `SHA256SUMS.txt`. Maiúsculas e minúsculas são equivalentes. Se houver diferença, não execute nem extraia o arquivo. Baixe de novo da página oficial e repita a conferência.

A soma SHA-256 ajuda a detectar um download alterado ou incompleto. Ela não substitui uma assinatura digital.
