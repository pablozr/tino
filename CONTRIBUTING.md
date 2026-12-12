# Contributing

## Commits

Commit messages are in English and follow Conventional Commits:

```
type(scope): imperative summary
```

- Types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `ci`, `perf`, `build`, `revert`.
- Scopes: `core`, `vault`, `agent`, `server`, `web`, `desktop`, `evals`, `ci`, `deps`, `release`. Cross-cutting changes (`docs`, `chore`, `refactor`, `test`, `ci`) can omit the scope.
- The summary starts in lowercase, has no trailing period, and the first line is at most 100 characters.
- One small logical unit per commit, together with its tests.
- No attribution trailers of any kind (`Co-Authored-By`, `Generated with`).

CI runs `scripts/check-commits.ts` over the commits of each pull request or push. You can run it locally: `node scripts/check-commits.ts origin/main..HEAD`. The first commits of the history are in Portuguese and predate the convention; they are not rewritten, and the check only looks at the range it receives.

## Before each commit

Run `npm run verify` (typecheck, layer checks, eval fingerprint check, tests and build). It must pass.

## Documentation links

Run `npm run check:docs` to check local links and Markdown heading anchors in the root README and Markdown files under `docs/`. The same check runs in `npm run verify` locally and in CI. It skips external URLs and reports the source file and line for each broken link.

## Releases

Para gerar o changelog local da main, atualize as referências e as tags com `git fetch origin --tags`. Então rode `node scripts/release-notes.ts --output CHANGELOG.md`. O script segue a linhagem da main e mostra `feat`, `fix`, `perf` e `revert`, agrupados por versão. Mudanças sem tag ficam em `Unreleased`.

Para ver só as notas locais, use `node scripts/release-notes.ts --notes` (a seção mais recente da main) ou `node scripts/release-notes.ts --notes --ref v0.1.0` (uma tag existente). Use `--output notas.md` para salvar o texto. A versão continua a ser decidida pelo fluxo abaixo.

O fluxo usa [git-cliff](https://git-cliff.org) 2.14.2 para calcular a versão e gerar o changelog técnico. O título do PR vira a mensagem do commit após o squash. Mantenha a convenção acima e o sufixo `(#123)` que o GitHub acrescenta ao juntar o PR.

Para conferir as notas públicas em português, rode `node scripts/release-notes.ts --pt-br --ref HEAD`. O script agrupa os PRs de `feat`, `fix`, `perf` e `revert` por assunto e inclui links para o GitHub. A prévia considera o histórico principal desde a última tag `vX.Y.Z`, ou desde o início na primeira versão. Na publicação, `--ref refs/tags/vX.Y.Z` inclui o commit marcado e para antes da tag anterior. Confira o resumo do job `preview` e ajuste os textos em `scripts/release-notes.ts` se um assunto precisar de uma descrição mais específica.

The version is the one in `apps/desktop/package.json`, which is what the installer uses ([ADR 0015](docs/adr/0015-empacotamento-windows.md)). While the version starts with 0, `feat` raises the minor and `fix` the patch; a breaking change does not jump to 1.0 by itself, that is the owner's decision. The first release is `v0.1.0`, the version the desktop app already has.

1. **Prévia**. Rode `npx git-cliff@2.14.2 --bumped-version` para ver a próxima versão e `node scripts/release-notes.ts --pt-br --ref HEAD` para conferir as notas. No GitHub, use **Actions → release → Run workflow**.
2. **Release pull request**: on a branch, run `npx git-cliff@2.14.2 --bump -o CHANGELOG.md` and `npm version <X.Y.Z> -w @tino/desktop --no-git-tag-version --allow-same-version` (the same number the preview printed, without the `v`; `--allow-same-version` is what lets the first release, `0.1.0`, pass, since the app already has that version). Run `npm run verify` and open a pull request titled `chore(release): vX.Y.Z`.
3. **Tag**: after the merge, the owner tags the merge commit and pushes the tag: `git tag vX.Y.Z <commit>` and `git push origin vX.Y.Z`. The `release` workflow checks that the tag matches `apps/desktop/package.json` and creates the GitHub release with the version notes and the Windows installer.

The `release` workflow runs independently of `verify` and starts only on manual dispatch or a release tag. Both runs provide the `tino-windows-installer` artifact. A manual run also previews the next version and leaves releases untouched.

## Live agent evals

Evals that call the real agent run only by hand (`npm run eval`), never in CI, because they spend the Claude subscription. `npm run eval:dry` prints the plan and calls nothing. See [packages/evals/README.md](packages/evals/README.md).

## Agent behavior changes

Changing a prompt, a tool, the SDK options, the limits, the models or a `core` schema the model reads changes the agent behavior fingerprint, and `npm run verify` fails once a live baseline exists. Re-run the live evals and commit the new baseline with the command the check prints. If the change cannot affect the agent (a comment, a rename), `npm run eval:fingerprint -- --accept "<reason>"` records it without spending, but only the project owner decides to use it. Found an edge case? Follow "Found an edge case?" in the evals README.

## Data

User data (courses, progress, conversations) is never versioned. Fixtures and examples must be fictional.
