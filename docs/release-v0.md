# Release v0 do Tino

**Versão proposta: `v0.1.0`.** É a primeira tag prevista no `cliff.toml` e corresponde à versão do instalador em `apps/desktop/package.json`. A prévia do git-cliff sobre a main confirmou esse número.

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

## Conferir o download

1. Na [página oficial de versões](https://github.com/pablozr/tino/releases), baixe `SHA256SUMS.txt` em **Assets** da mesma versão do instalador ou do zip. Abra o texto no Bloco de Notas.
2. Na pasta do download, abra o PowerShell e rode apenas o comando do arquivo que você baixou. Troque o nome do exemplo pelo nome exato do arquivo. Para o zip, faça isso antes de extrair.

   ```powershell
   Get-FileHash -Algorithm SHA256 -LiteralPath '.\Tino-Setup-0.1.0.exe' | Select-Object -ExpandProperty Hash
   Get-FileHash -Algorithm SHA256 -LiteralPath '.\Tino-0.1.0-win.zip' | Select-Object -ExpandProperty Hash
   ```

3. Compare os 64 caracteres com a linha do mesmo arquivo em `SHA256SUMS.txt`. Maiúsculas e minúsculas são equivalentes. Se houver diferença, não execute nem extraia o arquivo. Baixe de novo da página oficial e repita a conferência.

A soma SHA-256 ajuda a detectar um download alterado ou incompleto. Ela não substitui uma assinatura digital.
