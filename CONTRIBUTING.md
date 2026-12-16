# Como contribuir

O Tino é um app pessoal, mas o repositório segue as mesmas regras de qualquer projeto: um card por vez, um PR pequeno e a checagem verde antes de abrir a revisão. O CI do GitHub cobre os PRs de docs, telas e pacotes; o `verify` local pela fila fica para o que mexe no desktop, no instalador, no CI ou no release.

## Rodar o app

Requisitos: Windows 11 e Node 24 (`>=24.15`). Para usar o orientador de verdade, instale e entre no [Claude Code](https://claude.com/claude-code).

Na raiz do repositório:

```
npm install
```

| Comando | O que faz |
|---|---|
| `npm run dev:fake` | Sobe o servidor e a interface com um orientador falso. Não chama modelo, bom para mexer na tela. |
| `npm run dev` | Sobe o servidor e a interface com o orientador real, usando `dados/` como pasta de dados. |
| `npm run desktop` | Compila a interface e a casca e abre o app em Electron. Usa os estudos de `Documentos\Tino`, com as preferências, o índice e os logs em `.cache/`. |
| `npm run index:rebuild` | Reconstrói o índice SQLite a partir dos arquivos. |
| `npm run usage:report` | Lê os registros de execução e mostra tokens e custo estimado, sem gravar nada. |
| `npm run dist` | Gera o instalador do Windows em `apps/desktop/out/installer`. |
| `npm run dist:zip` | Gera só o zip portátil, para máquinas com o Smart App Control ligado. |
| `npm run eval:dry` | Mostra o plano dos evals sem chamar o modelo. |

Os dados do usuário ficam em `Documents/Tino`; durante o desenvolvimento, `dados/` é usado e fica fora do Git. Para um passeio com dados fictícios e o orientador falso, veja o [guia de demonstração](docs/demo-cofre-exemplo.md).

## Um card, um PR pequeno

- Cada card vira um PR com um objetivo claro e os testes que o cobrem.
- Não misture correção, refatoração e funcionalidade nova no mesmo PR.
- Um commit por unidade lógica, junto com os testes dela.
- Trabalhe em uma branch própria, criada a partir de `main`. Não faça push direto na `main`.

## Commits

As mensagens são em inglês e seguem o Conventional Commits:

```
type(scope): resumo no imperativo
```

- Tipos: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `ci`, `perf`, `build`, `revert`.
- Escopos: `core`, `vault`, `agent`, `server`, `web`, `desktop`, `evals`, `ci`, `deps`, `release`. Mudanças transversais (`docs`, `chore`, `refactor`, `test`, `ci`) podem ficar sem escopo.
- O resumo começa em minúscula, não termina com ponto e a primeira linha tem no máximo 100 caracteres.
- Uma unidade lógica pequena por commit, junto com os testes.
- Nenhuma linha de atribuição (`Co-Authored-By`, `Generated with`).

O CI roda `scripts/check-commits.ts` nos commits de cada PR ou push. Para conferir antes:

```
node scripts/check-commits.ts origin/main..HEAD
```

Os primeiros commits do histórico estão em português e são anteriores à convenção. Eles não são reescritos, e a conferência só olha o intervalo que recebe.

## Verificação

Antes de cada commit e de abrir o PR, rode as checagens rápidas do pacote que você mexeu: o `vitest` do pacote e o `typecheck`. Por exemplo:

```
npm run typecheck -w @tino/web
npm run test -w @tino/web
```

O PR que **não** toca `apps/desktop/`, o instalador, `.github/workflows/` nem o release não precisa de `npm run verify` local. A evidência é o CI do GitHub verde no head exato do PR (`gh pr checks <N>`), com só o `check:evals` vermelho aceito. O `check:evals` falha quando a baseline está antiga, igual na `main`; sozinho, ele não reprova o PR.

O PR que toca `apps/desktop/`, o instalador, o CI ou o release continua com o `npm run verify` local pela fila. O comando passa por codificação, links dos docs, typecheck, regras de camadas, impressão digital dos evals, testes, build e um smoke do servidor, e precisa terminar com saída 0.

### Como ler o CI

No job `verify`, quando a baseline está antiga, o passo `npm run verify` falha no `check:evals` e pula teste, build e smoke. O job conta como verde quando:

- `check:encoding`, `check:docs`, `typecheck` e `check:layers` passaram no log antes da falha;
- a falha é só a impressão digital dos evals;
- o passo "Measure test coverage" está verde.

Como o build não roda nesse caso, o PR que toca `apps/web` ou `packages/` também registra o `npm run build` local verde. Atualizar a baseline custa eval pago: só com pedido do dono do projeto.

### Fila do verify

O time roda um `verify` por vez na mesma máquina; dois ao mesmo tempo estouram o tempo dos testes. Na máquina do time, use a fila `verify-queue.ps1`, que fica na pasta compartilhada do time, fora do repositório:

```powershell
powershell.exe -NoProfile -File '<pasta-do-time>\verify-queue.ps1' -Name '<seu nome>' -Card <id> -Log '.\verify-<id>.log'
```

O script entra no fim da fila, espera a vez, roda o `npm run verify` no worktree atual e devolve o mesmo código de saída. Use uma entrada por pessoa de cada vez e não crie nem edite a trava à mão.

### Evals com o agente real

Evals que chamam o agente de verdade rodam só à mão (`npm run eval`), nunca no CI, porque gastam a assinatura do Claude. `npm run eval:dry` mostra o plano e não chama nada. Veja [packages/evals/README.md](packages/evals/README.md).

### Mudanças de comportamento do agente

Mudar um prompt, uma ferramenta, as opções do SDK, os limites, os modelos ou um schema do `core` que o modelo lê muda a impressão digital do agente. A baseline viva é só a referência de comparação, não entra na impressão digital. Quando o comportamento diverge da baseline, `npm run eval:fingerprint` apenas avisa na execução local e termina com 0; com `CI` definido ou `--strict` (`npm run check:evals:strict`), ele falha até existir uma baseline nova. Rodar os evals vivos de novo e gravar a baseline gasta a assinatura do Claude, então só acontece com pedido explícito do dono do projeto. Se a mudança não puder afetar o agente (um comentário, um nome), `npm run eval:fingerprint -- --accept "<motivo>"` registra isso sem gastar, mas só o dono do projeto decide usar essa opção. Achou um caso de borda? Siga o "Found an edge case?" do README dos evals.

## Links da documentação

Rode `npm run check:docs` para conferir os links locais e os âncoras dos títulos no README da raiz e nos arquivos Markdown de `docs/`. A mesma conferência roda no `npm run verify` e no CI. Ela ignora URLs externas e mostra o arquivo e a linha de cada link quebrado.

## Releases

Para gerar o changelog local da main, atualize as referências e as tags com `git fetch origin --tags`. Depois rode `node scripts/release-notes.ts --output CHANGELOG.md`. O script segue a linhagem da main e mostra `feat`, `fix`, `perf` e `revert`, agrupados por versão. Mudanças sem tag ficam em `Unreleased`.

Para ver só as notas locais, use `node scripts/release-notes.ts --notes` (a seção mais recente da main) ou `node scripts/release-notes.ts --notes --ref v0.1.0` (uma tag existente). Use `--output notas.md` para salvar o texto. A versão continua a ser decidida pelo fluxo abaixo.

O workflow de release calcula a versão a partir dos Conventional Commits com o [git-cliff](https://git-cliff.org) (configurado em `cliff.toml`, fixado em 2.14.2 e rodado com `npx`, então não é dependência do projeto). Os pull requests entram por squash, então **o título do PR vira o commit** e precisa seguir o formato acima. Mantenha o sufixo `(#123)` que o GitHub acrescenta ao juntar o PR. Só `feat`, `fix`, `perf` e `revert` aparecem no changelog; `docs`, `chore`, `refactor`, `test`, `ci` e `build` não aparecem. Commits fora da convenção (o começo do histórico) são ignorados.

Para gerar as notas públicas em português, o script `scripts/release-notes.ts` agrupa os PRs de `feat`, `fix`, `perf` e `revert` por assunto e inclui links para o GitHub. A prévia considera o histórico principal desde a última tag `vX.Y.Z` ou desde o início na primeira versão. Confira o resumo do job `preview` e ajuste os textos no script se um assunto precisar de uma descrição mais específica.

A versão é a de `apps/desktop/package.json`, que é a que o instalador usa ([ADR 0015](docs/adr/0015-empacotamento-windows.md)). Enquanto a versão começa com 0, `feat` sobe a minor e `fix` a patch; uma mudança que quebra compatibilidade não pula para 1.0 sozinha, isso é decisão do dono. A primeira release é a `v0.1.0`, a versão que o app desktop já tem.

1. **Prévia**. Rode `npx git-cliff@2.14.2 --bumped-version` para ver a próxima versão e `node scripts/release-notes.ts --pt-br --ref HEAD` para conferir as notas. No GitHub, use **Actions → release → Run workflow**.
2. **PR de release**: em uma branch, rode `npx git-cliff@2.14.2 --bump -o CHANGELOG.md` e `npm version <X.Y.Z> -w @tino/desktop --no-git-tag-version --allow-same-version` (o mesmo número que a prévia mostrou, sem o `v`; o `--allow-same-version` é o que deixa a primeira release, `0.1.0`, passar, já que o app tem essa versão). Rode `npm run verify` e abra um pull request com o título `chore(release): vX.Y.Z`.
3. **Tag**: depois do merge, o dono marca o commit do merge e envia a tag: `git tag vX.Y.Z <commit>` e `git push origin vX.Y.Z`. O workflow `release` confere que a tag bate com `apps/desktop/package.json` e cria a release do GitHub com as notas em português, o instalador e o zip portátil. Para reproduzir a geração das notas de uma tag existente, substitua `vX.Y.Z` pela versão publicada e rode `node scripts/release-notes.ts --pt-br --ref refs/tags/vX.Y.Z --output notes.md`.

O workflow `release` roda independentemente do `verify`, por acionamento manual ou por tag de release. Nos dois casos, o artefato `tino-windows-installer` contém o instalador `.exe`, o manifesto `latest.yml` e o arquivo `.exe.blockmap` da atualização automática. O artefato `tino-windows-zip` contém o `.zip` portátil. A execução por tag anexa os cinco arquivos à release: o instalador, o `.exe.blockmap`, o `latest.yml`, o zip portátil e o `SHA256SUMS.txt`. A execução manual roda a prévia, o empacotamento e o job `release-assets`, que gera e confere `SHA256SUMS.txt` e as notas em português com os artefatos reais e publica o resumo e o artefato `tino-release-files`, sem publicar release nem criar tag.

## ADRs

As decisões de arquitetura ficam em [`docs/adr/`](docs/adr/), um arquivo por decisão, com o contexto, o que foi decidido e o custo. O índice está em [`docs/adr/README.md`](docs/adr/README.md). Os ADRs são escritos em português.

Um ADR aceito não é editado. Quando a decisão muda, um ADR novo a substitui, e o antigo recebe o status "Substituído por NNNN". Uma decisão nova de arquitetura vira um ADR; não deixe a regra só no código.

Decisões sensíveis precisam do dono do projeto antes do merge: ADR novo ou alterado, dependência nova ou major, regra de camadas, CI, prompts, modelos ou baseline dos evals e formato dos arquivos do cofre.

## Dados

Dados de usuário (cursos, progresso e conversas) nunca vão para o Git. Fixtures e exemplos precisam ser fictícios.
