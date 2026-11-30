# Contributing

## Commits

Commit messages are in English and follow Conventional Commits:

```
type(scope): imperative summary
```

- Types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `ci`, `perf`, `build`, `revert`.
- Scopes: `core`, `vault`, `agent`, `server`, `web`, `desktop`, `evals`, `ci`, `deps`. Cross-cutting changes (`docs`, `chore`, `refactor`, `test`, `ci`) can omit the scope.
- The summary starts in lowercase, has no trailing period, and the first line is at most 100 characters.
- One small logical unit per commit, together with its tests.
- No attribution trailers of any kind (`Co-Authored-By`, `Generated with`).

CI runs `scripts/check-commits.ts` over the commits of each pull request or push. You can run it locally: `node scripts/check-commits.ts origin/main..HEAD`. The first commits of the history are in Portuguese and predate the convention; they are not rewritten, and the check only looks at the range it receives.

## Before each commit

Run `npm run verify` (typecheck, layer checks, tests and build). It must pass.

## Live agent evals

When the evals package lands, evals that call the real agent will run only by hand (`npm run eval`), never in CI, because they spend the Claude subscription.

## Data

User data (courses, progress, conversations) is never versioned. Fixtures and examples must be fictional.
