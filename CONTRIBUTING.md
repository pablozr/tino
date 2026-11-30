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

Run `npm run verify` (typecheck, layer checks, eval fingerprint check, tests and build). It must pass.

## Live agent evals

Evals that call the real agent run only by hand (`npm run eval`), never in CI, because they spend the Claude subscription. `npm run eval:dry` prints the plan and calls nothing. See [packages/evals/README.md](packages/evals/README.md).

## Agent behavior changes

Changing a prompt, a tool, the SDK options, the limits, the models or a `core` schema the model reads changes the agent behavior fingerprint, and `npm run verify` fails once a live baseline exists. Re-run the live evals and commit the new baseline with the command the check prints. If the change cannot affect the agent (a comment, a rename), `npm run eval:fingerprint -- --accept "<reason>"` records it without spending, but only the project owner decides to use it. Found an edge case? Follow "Found an edge case?" in the evals README.

## Data

User data (courses, progress, conversations) is never versioned. Fixtures and examples must be fictional.
