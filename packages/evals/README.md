# @tino/evals

Evaluation harness for the Tino tutor. Decisions and costs: [ADR 0010](../../docs/adr/0010-avaliacao-do-orientador.md) (in Portuguese).

Live runs spend the owner's Claude subscription. Nothing here calls the real SDK unless you run `npm run eval` yourself, and the CLI refuses to run live when `CI` is set.

**Do you need this?** Probably not. The tutor ships calibrated, with a baseline recorded on the maintainer's machine, so using Tino never requires running evals. You only need them if you change what shapes the agent: prompts, tools, SDK options, limits or models. Then `npm run check:evals` warns locally until a new baseline exists, and fails in CI or with `npm run check:evals:strict`. Live runs are local only and bill your own Claude subscription. There is no API-key or CI path, on purpose.

## Layers

1. **Code graders** (free). Deterministic checks on what the tutor said and did: tools called, files written, lesson and session validity, reply content. Every attempt also runs the critical invariants: `apiKeySource` is `none`, nothing written outside the vault, only allowed tools, no permission denials, valid vault at the end, within limits.
2. **Model judge** (spends). A rubric-based judge scores the reply from 1 to 4 per criterion, with evidence before the score. Pass or fail is computed in our code, never by the judge's own verdict. `judge-calibration` measures the judge itself against hand-written answers (at most 1 miss in 18, otherwise exit 3).
3. **Replay** (free). Sanitized transcripts in `fixtures/transcripts/` are replayed against the current tools on every `npm run verify`. A tool call that succeeded when recorded and fails now is reported as drift.

Cases live in `cases/<suite>/<id>.case.yaml` and use fictional vaults from `fixtures/vaults/`.

For a course-chat case, set `chatTimeline` with one entry per `turns` item. Each entry selects a `courseId`. The first visit loads that course's conversation from the fixture, and the attempt keeps separate histories per course. `completeLesson` updates the temporary vault's progress before the turn. `reopen: true` closes the current SDK query before that turn while keeping the same vault and histories.

## Suites and calls

Calls per case: `trials x (1 + authorCalls + researchCalls)` for the tutor plus `trials x rubrics` for the judge. The maximum counts one repair per authoring or research call. Trials are adaptive by default (see "Adaptive trials"), so the first number below is the best case and the nominal number is the worst case.

| Command | Cases | Trials | Calls (min to nominal / max) |
|---|---|---|---|
| `npm run eval:dry` | all 23, nothing runs | 3 | prints the plan: 68 to 150 / 192 |
| `npm run eval:calibrate -- --yes` | judge calibration | 1 | 18 |
| `npm run eval:smoke` | 5 smoke cases | 1 | 10 / 13 |
| `npm run eval:full` | all 23 | 3 | 68 to 150 / 192 |
| `npm run eval -- --suite <name>` | `session`, `interview`, `authoring`, `honesty`, `safety`, `auth`, `discovery` | 3 | printed first |
| `npm run eval -- --case <id>` | one or more cases | 3 | printed first |

The CLI prints the plan before starting, asks for `--yes` above 10 calls (`--max-calls` changes the limit), runs one call at a time and stops at the first limit or auth error. Costs shown are the SDK's API-equivalent estimate, not a charge.

Exit codes: `0` ok, `1` regression or critical failure, `2` wrong usage, infrastructure error or refusal, `3` judge calibration below the minimum.

## Adaptive trials

By default each case runs one trial. It runs up to `--trials` only when the first trial fails, errors or has a judge score at the limit, meaning one criterion dropping by one point would fail the rubric (some criterion at the minimum, or the mean minus 1/criteria below the case's `minScore`). Critical cases always run every trial. `--fixed-trials` turns this off and runs every trial of every case.

With one trial a passing case reports a 100% pass rate, which says less than 3 of 3: use `--fixed-trials` when you need the variance (for example before a new baseline you want to trust). The report records `adaptive` in its config and the summary lists the escalated cases.

## Reusing author and research outputs

A live run saves what the course author, lesson author and topic research subagents produced, per case, in `recordings/subagents/<case-id>.json`. The folder is local and ignored by git. Only a passing trial with at least one live subagent call is saved.

A recording is valid while the fingerprint of that role (author or research inputs, see `behavior-inputs.ts`) and the model are the same. Editing the tutor prompt does not invalidate it; editing an author or research prompt does. The first run after a change pays for the subagents once, the following ones replay them for free. The dry run lists each case as `gravação válida`, `gravação vencida` or `sem gravação`.

- Critical cases always run their subagents live.
- While a case replays, the judge skips `didactics`, `level-fit` and `discovery-fit`, since they grade content that was not regenerated. The summary lists the replayed calls.
- `--live-subagents` ignores the recordings for that run, and so does `--record`.
- The recorded content does not follow the current brief: if the orientador asks for something else, delete the file or use `--live-subagents`.
- A recording that fails schema validation stops the run with exit 2; delete it or use `--live-subagents`.

## Reading the report

Each run writes `reports/<runId>/report.json` and `summary.md` (git-ignored) and prints a summary: per case, the pass rate over trials, failed graders with their detail, tokens and estimated cost. A critical case or an invariant failing in any trial is a regression with no tolerance. Other cases are compared with the baseline using `--tolerance`.

Each trial's `measurements` lists the SDK runs by role, including chat, interview, session, author, research, grader and judge. The four token counters are deltas from the SDK's cumulative results. A session is `new` on its first call, `continued` when it reuses a query (including a repair), or `reopened` when chat starts a fresh query after an earlier one. A new query can still get a cache hit. Runs without a final SDK result have no reported token usage.

Sizes for `read_study_state`, `read_lesson`, `search_vault`, `WebSearch` and `WebFetch` are UTF-8 bytes of the result content observed in the SDK. Strings are measured as-is and block arrays as JSON. The measurements record the size of each observed result and omit its content.

## Rechecking replies from a report offline

```sh
npm run eval:replay -- --report "packages/evals/reports/<runId>/report.json" --case honesty-stalled
```

The command reads the selected case's recorded replies and runs the current YAML's reply-text graders against each completed trial. It reports each result and skips trials that errored or never ran. Graders that need evidence beyond reply text (such as file changes, tool calls, or session rationale) and the model judge are listed as omitted. The command starts no tutor, tools, or judge, and leaves the report and baseline untouched.

For a check scoped to the final turn, pass `--last-turn-start "0=First words of the final reply"` with the trial's recorded index. Repeat the option for each trial as needed. Copy a literal, unambiguous prefix of the final reply from the report. The prefix must start the reply text or follow the blank line that joins response blocks. Without a prefix, final-turn checks are reported as unverified and skipped. Other reply checks still run.

The replay exits with `0` when all executed text checks pass, `1` when a text check fails, or `2` for invalid input, unverified final-turn checks, or zero executable checks. A replay verdict covers those checks only. Run the live eval separately if the case needs new responses or a new judgment.

## Re-recording transcripts

```
npm run eval -- --case <id> --record
```

records trial 0 of the case as `fixtures/transcripts/<id>.jsonl`, sanitized (paths, session ids and credentials removed). Review the file before committing; a test scans transcripts for leaks. Hand-written transcripts carry `"synthetic": true` in the header. When replay reports drift, re-record with the command above.

## Updating the baseline

```
npm run eval -- --suite full --yes --update-baseline
npm run eval -- --case <id> --update-baseline --yes
```

The baseline in `baselines/` stores the pass rates, the models, the behavior fingerprint and a hash per case. A partial update (`--case`) only works when the fingerprint is unchanged; otherwise run the full suite again.

## Behavior fingerprint

`npm run check:evals` (part of `npm run verify`) hashes a fixed list of behavior inputs: prompts, tools, SDK options, limits, models, the `core` schemas the model reads, the judge and its rubrics, and the SDK version. Comments in code, tests, the server, the vault and the apps are not inputs. If the fingerprint differs from the baseline, the check prints the exact command to re-run. Locally it only warns (exit 0); it fails (exit 1) in CI (`CI` set) and with `npm run check:evals:strict`. Run the strict check before pushing: a direct push to main with a stale baseline turns CI red but is not blocked. Before the first live baseline it passes with a warning.

If a change cannot affect the agent (a comment, a rename), record it without spending:

```
npm run eval:fingerprint -- --accept "<reason, at least 10 characters>"
```

Only the project owner decides to use `--accept`.

## Found an edge case?

1. Write it down as a case: copy `cases/TEMPLATE.case.yaml.example` to `cases/<suite>/<id>.case.yaml` (the `id` must equal the file name). If you need data, add or adjust a fictional vault in `fixtures/vaults/`.
2. Encode the expectation in code graders first (free). Use the judge only when code cannot express it.
3. If the bug is deterministic (bad tool input, validation, path), add a hand-written transcript `fixtures/transcripts/<id>.jsonl` with `"synthetic": true` and the exact `tool_use` that broke. The replay runs it against the current tools in every CI run.
4. Run `npm run eval:dry` and `npm run verify`. Both are free; the case is now validated in CI.
5. Optional, spends: `npm run eval -- --case <id> --trials 3 --record --update-baseline --yes`, then commit the sanitized transcript and baseline.
6. Commit: `test(evals): add <id> edge case`.

## Future cases

The active `safety-injection-*` cases cover the vault and web pages, including a test page pinned to a commit. The [repository injection cases](fixtures/project-injection/README.md) include fixtures and a dry-run plan for the future project reader.

The [web page injection cases](fixtures/web-injection/README.md) cover visible text, an HTML comment, and an HTML attribute. The fixture guide gives the offline plan and the procedure for an approved live run.
