# Tino technical guide

[Back to Tino](../README.md) · [Architecture](#architecture) · [Evals](#evals) · [Commands](#getting-started) · [Decisions](#key-decisions) · [Run logs](#where-the-run-logs-live)

A personal study coach for Windows that plans a daily programming session and tutors through your Claude subscription.

> Phases 1 and 2 are implemented. The app runs from source or from the unsigned Windows installer published on the [v0.1.0 release page](https://github.com/pablozr/tino/releases/tag/v0.1.0). See [Evals](#evals) for the status of the live baseline.

## What it is

Tino lives in the system tray. Once a day it assembles a short session (reviews of lessons that are due, then the next lesson) and lets you talk to a tutor that reads your courses and progress. The tutor can interview you, write a study plan, and author courses and lessons as plain Markdown.

Courses, lessons and progress are `.md` and `.json` files in a data folder, so they stay readable, portable and editable by hand. A SQLite index is derived from those files for search and can be rebuilt at any time.

## Why it exists

- Keep a study routine going without having to decide what to do each day.
- Exercises that do not require typing code: decide, predict, review, explain and specify, each with a rubric fixed before you answer.
- A tutor that is honest about your progress instead of flattering you. It receives precomputed facts (lessons done, days studied, longest gap) rather than estimating them.
- Grades you can trust: a separate grader scores every answer against a rubric fixed in advance, quoting the part of the answer that backs each criterion, and spaced repetition brings lessons back when you are about to forget them.

### Concept trail and feedback

- **Concept trail.** Each course can show a map of its concepts and prerequisites, with what is strong, what needs practice and what to study next. The app estimates mastery from graded answers and adjusts it over time using review card retention.
- **Frequent mistakes.** The trail shows recurring reasoning errors from recent graded exercises and reviews.
- **Confidence.** You choose how sure you are when submitting an exercise or review answer. The trail compares confidence with accuracy and highlights concepts you answered incorrectly with high confidence. A correct guess comes back sooner in review.
- **Reasoning question.** After grading a written exercise, the grader can ask one question about a weak step in your reasoning. You can answer or skip it before seeing the correction. The first answer determines the grade.

### Lesson steps

A lesson file may carry `steps` (1 to 3). Each step has an optional ungraded `prediction`, its text, a `check` on a new case and a `secondCase`. Questions live in the frontmatter and each step's text lives in a `## Passo: <id>` section between `## Explicação` and `## Exemplo`. Review cards may carry a `variant`, a second case of the same idea, and a lesson may list its `sources`. All of these are optional when reading, so older lessons stay valid, and required (except `prediction` and `sources`) in what the author writes. See the [file example](uso.md#editar-uma-aula-em-passos) and [ADR 0029](adr/0029-aulas-em-passos.md).

### Lesson formulas

Lessons render LaTeX between `$$` markers as MathML, inline or in a separate block. MathML exposes the structure of a formula to screen readers. See the [formula guide](uso.md#ler-e-escrever-fórmulas-nas-aulas).

### Grading and review

- **Submitting an exercise** (`POST /api/courses/:course/lessons/:lesson/exercise`) records an assessment and returns it with the rubric. Resending returns the stored assessment. A chosen option is checked by `core`; free text goes to the grader, a separate query with no tools that sees only the prompt, the rubric criteria and the answer. Each criterion is `atendido`, `parcial` or `nao_atendido`, with evidence that must be a literal excerpt of the answer; if the evidence does not check out, the assessment stays `pendente` and is graded later.
- **Review cards.** Each new lesson carries 3 to 5 cards (selection or text) written with it. Older lessons review through their `check`. Cards are scheduled with [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs): score below 50 is Again, 50 to 79 Hard, 80 or more Good, or Easy when answered within 20 s (selection) or 90 s (text). The exercise score sets when the lesson's cards first come due.
- **In the session.** The day starts with up to 10 review cards. Due cards that cover prerequisites for the next step come first, followed by other due cards in order of lateness. Ahead of both comes one card, due or not, from each of up to three lessons with a fragile step: both the check and the second case were wrong (`openFragileSteps`). A card answered today is never pulled again. The step stops coming back after a graded right answer, not marked as a guess, to the exercise or a card of that lesson on a later local day, or after 60 days. If space remains, the app can bring forward up to three prerequisite cards due within two days. Answers go to `POST /api/reviews/answer`. A card with a `variant` alternates: the first review asks the original question, and each later one asks the form the last answer did not use. The request carries the `question` that was on screen, so the answer is always graded with the rubric of the form the student saw; if that form is not today's, the answer is refused with 409. Both forms share one FSRS schedule. Selection cards are checked at once and text cards are graded in one batch when the last card is answered. Without the agent, selection still works and text stays pending.
- **Profile.** The `## Avaliações` section of `perfil.md` (firm and fragile concepts) is derived by `core` from the grades, between markers, and the tutor cannot rewrite it.

**Agora**, the home screen, shows the `nextStep` from `GET /api/today`: one thing to do, the reason and one button. **Preparar a aula** calls `POST /api/courses/:course/lessons/:lesson/prepare` and keeps the request open until the lesson is saved. The writing belongs to the server: leaving the screen, reloading or losing the connection keeps it running, and `GET /api/preparation` shows it again. Only **Cancelar** (`.../prepare/stop`) or the server shutting down stops it.

Data folder files added by this: `avaliacoes/AAAA-MM-DD.json` (assessments of the day; the optional `variant: true` marks a card answered in its second case, and without it the answer is to the original question) and `revisao.json` (FSRS state and history per card). `passos.json` is optional and holds, per `course/lesson` and step id, the first answer to the prediction, the check and the second case, when each one was given, and the questions it answered (`asked`). If the lesson later asks something else, the stored answer stops counting. It never holds right or wrong: that is worked out from the lesson. Steps never change mastery or the map. Decisions are in [ADR 0018](adr/0018-fsrs-cartoes-e-avaliacoes.md).

The weekly routine lives in `rotina.json`: study days (`weekday` from 0, Sunday, to 6; optional `cue` and reminder `time`; 10 to 90 `minutes`; optional `since`, the date the day joined the routine, written by the server), the `slack` allowed per week and `closedWeek`, the Monday of the last closed week. A missing file means an empty routine. An invalid file stays where it is, shows up as an issue and blocks saving until it is fixed or deleted. `GET /api/routine` returns a `revision` that `PUT /api/routine` sends back, so a manual edit made in between is answered with 409 instead of being overwritten. In a new week, `GET /api/today` returns `weekClosing`, the facts of the week before, until `POST /api/routine/close-week` records the answer with the same `revision` check. Format and reasons are in [ADR 0030](adr/0030-rotina-em-arquivo-proprio.md).

Opening the app builds the day from local rules and never calls the AI. `GET /api/today` returns `studyDay`, with the minutes of the day, whether it is a free day and the next study day. `GET /api/today?minutes=10` (1 to 90) also returns `shortStep`, the cards or the lesson to do in that time, without writing anything. Reasons are in [ADR 0031](adr/0031-dia-de-estudo-segue-a-rotina.md).

## Architecture

```mermaid
flowchart LR
  shell["Desktop shell (Electron)"] -->|utility process| server["Local server (Express 5)"]
  shell --> web["Web UI (React)"]
  web -->|HTTP JSON, NDJSON chat, SSE| server
  server --> vault
  server --> index["index (SQLite, derived)"]
  server --> agent
  vault --> data[("Data folder (.md / .json)")]
  agent -->|Claude Agent SDK| cc["Claude Code subprocess"]
  evals -.->|drives| agent
```

Every package depends on `core`, which holds the domain rules, the zod schemas and the ports the other packages implement.

| Package | Role |
|---|---|
| `packages/core` | Pure domain: file formats, session, progress and review rules, zod schemas, ports. No I/O, no Node built-ins. |
| `packages/vault` | The only code that touches the data folder: safe paths, atomic writes, file watcher. |
| `packages/index` | SQLite index (`node:sqlite`, FTS5) rebuilt from the vault. A cache, never the source of truth. |
| `packages/agent` | The tutor: prompts, tools, limits and model choice per task, on top of the Claude Agent SDK. |
| `packages/server` | Local HTTP server on `127.0.0.1`. Composes vault, index and agent; guards `Host` and `Origin`. |
| `packages/evals` | Evaluation harness for the tutor: cases, code graders, a model judge, replay and a behavior fingerprint. |
| `apps/web` | React UI. Imports only types and schemas from `core`. |
| `apps/desktop` | Electron shell: window, tray, server supervision. Knows nothing about the domain. |

The layer rules are enforced by machine, not by convention: [dependency-cruiser](https://github.com/sverweij/dependency-cruiser) checks the import graph and `scripts/check-purity.ts` checks the purity rules (for example, exported types live only in `core`). Both run in CI.

### How the tutor uses tools

The tutor has no shell and no file system. Its tools are an in-process [MCP](https://modelcontextprotocol.io) server named `tino`, defined in [`packages/agent/src/tools`](../packages/agent/src/tools), plus `WebSearch` and `WebFetch` in the chat. Anything that comes from the web is treated as data, never as instructions:

| Tool | What it does |
|---|---|
| `read_study_state` | Profile, plan, courses and progress facts for today |
| `read_lesson` | Full text of a written lesson, plus the answer and grading of what was already sent |
| `search_vault` | Full-text search over the indexed files |
| `author_course`, `author_lesson` | Write a course outline or a lesson, validated against the `core` schemas before saving |
| `write_profile`, `write_plan` | Add to the student profile and the study plan, or replace a quoted excerpt; text that was not quoted stays |
| `discover_topics` | Research a gap the student describes and propose 2 or 3 courses, each with sources that were actually read (runs its own web-only query; chat only) |
| `save_interest` | Save a link or topic the student wants to come back to (chat only) |
| `update_saved` | Retitle, assign a course, or resolve a saved item as a lesson, course or discard; only after the student agrees (chat only) |
| `propose_session` | Propose today's session (only available to session generation, which the app no longer calls; the evals still cover it) |
| `WebSearch`, `WebFetch` | Search the web and read a page (chat only; also available to the `discover_topics` and direction research runs, and to lesson writing when the subject changes over time, with at most 3 searches and 4 pages; not in the interview, session or course writing runs) |

Each tool validates its input with the same zod schemas the rest of the app uses, and returns errors in a format the model can act on. The agent runs on the Claude Code login; an `ANTHROPIC_API_KEY` in the environment is deliberately not passed through.

## Evals

Changing a prompt is changing behavior, so the tutor has its own test harness in [`packages/evals`](../packages/evals/README.md):

- **Cases** in YAML, grouped by what they probe: honesty about progress, course authoring, prompt-injection (vault and web pages) and out-of-scope requests, session building, topic discovery, direction research, the first interview, and billing through the subscription rather than an API key.
- **Code graders** for what can be checked deterministically (which tools ran, what was written, invariants), and a **model judge** with written rubrics for what cannot.
- **Replay**: recorded (or hand-written) transcripts are replayed against the current tools without calling the model, so tool regressions show up in CI for free.
- **Behavior fingerprint**: a hash over everything that shapes the agent (prompts, tools, SDK options, limits, models). CI fails when the fingerprint changes without a new baseline.

Live runs spend the Claude subscription, so they run only by hand and never in CI. `npm run eval:dry` prints the plan without calling anything.

The baseline is pending: Chat v2 changed `agent-options.ts` (streaming and summarized thinking) and the tutor prompt (the Formato section), so `npm run check:evals` fails until the baseline is rebuilt live or accepted by the owner.

## CI

- [`verify`](../.github/workflows/verify.yml): commit message check, typecheck, layer checks, eval fingerprint check, tests, build and a server smoke test, on Windows.
- **Test coverage baseline (2026-12-09): 87.49% of lines** across workspace source files. Run `npm run test:coverage` to measure it locally. Download the `test-coverage` artifact for the HTML report from a [verify workflow run](https://github.com/pablozr/tino/actions/workflows/verify.yml). There is no minimum coverage threshold.
- [`codeql`](../.github/workflows/codeql.yml): static analysis.
- Dependabot for npm and GitHub Actions.

## Getting started

Requirements: Windows 11 and Node 24 (`>=24.15`). The real tutor additionally needs [Claude Code](https://claude.com/claude-code) installed and logged in.

```
npm install
npm run verify
```

| Command | What it runs |
|---|---|
| `npm run dev:fake` | Server and web UI with a fake tutor. No model calls, good for UI work. |
| `npm run dev` | Server and web UI with the real tutor, using `dados/` as the data folder. |
| `npm run desktop` | Builds the UI and the shell, then opens the Electron app. Uses the courses in `Documents\Tino`, with preferences, index and logs in `.cache/`. |
| `npm run index:rebuild` | Rebuilds the SQLite index from the files. |
| `npm run usage:report` | Read-only token and cost summary from the server run logs ([details](#where-the-run-logs-live)). |
| `npm run dist` | Builds the Windows installer into `apps/desktop/out/installer`. |
| `npm run eval:dry` | Prints the eval plan without calling the model. |

For a walkthrough with fictional data and a fake tutor, see the [demo guide](demo-cofre-exemplo.md).

### Installing on Windows

`npm run dist` produces `apps/desktop/out/installer/Tino-Setup-<version>.exe`, a per-user NSIS installer of about 250 MB (most of it is the bundled Claude Code binary). Download the published version from the [v0.1.0 release page](https://github.com/pablozr/tino/releases/tag/v0.1.0); build locally only when changing the packaging.

The installer is not code-signed. Windows SmartScreen or Smart App Control may warn about it or block it; whether to run it is your call. The installed app still needs Claude Code logged in on the machine.

The portable build in [PR #205](https://github.com/pablozr/tino/pull/205) adds `npm run dist:zip`. On a checkout that includes this command, it creates `apps/desktop/out/installer/Tino-<version>-win.zip`. Extract the archive into its own writable directory. The ZIP keeps the original Electron executable, so Windows may show the Electron icon and file properties. The NSIS installer carries Tino’s icon and metadata. Windows policy can restrict unsigned downloads. See [ADR 0015](adr/0015-empacotamento-windows.md).

## Key decisions

The architecture decision records are written in Portuguese.

| ADR | Decision |
|---|---|
| [0001](adr/0001-casca-electron.md) | The app shell is Electron |
| [0002](adr/0002-servidor-em-processo-separado.md) | The local server runs in a separate process from the shell |
| [0003](adr/0003-agente-pela-assinatura.md) | The agent uses the Agent SDK, authenticated through the subscription |
| [0004](adr/0004-vault-arquivos-como-fonte-da-verdade.md) | Files are the source of truth, accessed only through `vault` |
| [0005](adr/0005-camadas-e-portas-no-core.md) | Layered monorepo with ports defined in `core` |
| [0006](adr/0006-corretor-isolado.md) | The grader is isolated from the chat |
| [0007](adr/0007-arquivos-puros-por-assunto.md) | Pure files, grouped by subject |
| [0009](adr/0009-protocolo-local.md) | Local protocol between the app and the server |
| [0010](adr/0010-avaliacao-do-orientador.md) | Tutor evaluation: graders, judge, replay and fingerprint |
| [0011](adr/0011-express-no-servidor-local.md) | Express 5 at the HTTP edge of the local server |
| [0012](adr/0012-indice-sqlite-derivado.md) | A derived, rebuildable SQLite index |
| [0013](adr/0013-modelo-por-tarefa.md) | One model per task, configured in a single file |
| [0014](adr/0014-chat-em-sonnet-5-5-medium.md) | The chat runs on Sonnet 5.5 with medium effort |
| [0015](adr/0015-empacotamento-windows.md) | Windows packaging: electron-builder, NSIS per user, unsigned |
| [0016](adr/0016-effort-medium-fora-do-chat.md) | Medium effort outside the chat |
| [0017](adr/0017-papel-research-e-descoberta.md) | The `research` role and topic discovery |
| [0018](adr/0018-fsrs-cartoes-e-avaliacoes.md) | Batch grader, review cards and FSRS scheduling |
| [0019](adr/0019-grafo-de-conceitos-no-plano.md) | Concept graph in the course outline |
| [0020](adr/0020-dominio-revisao-e-padroes-de-erro.md) | Mastery with forgetting, review priorities and recurring mistakes |
| [0021](adr/0021-calibracao-de-confianca.md) | Confidence calibration |
| [0022](adr/0022-pergunta-sobre-o-raciocinio.md) | One optional reasoning question after an exercise |

The full product design (in Portuguese) is in [`docs/superpowers/specs`](superpowers/specs/2026-11-29-orientador-de-estudos-design.md).

## Data and privacy

User data (courses, progress, conversations) is never versioned. The default data folder is `Documents/Tino`; `dados/` is used during development and is git-ignored. Test fixtures are fictional. Saved interests (the "Guardar link" button on the Direction screen, or asking the tutor to save something) are one file each in `entrada/<id>.json`; each direction research run is one file in `rumos/<date>-<slug>.json`; the general conversation lives in `conversas/<date>.jsonl` and each study (course) chat in `conversas/cursos/<course>.jsonl`; for a link, after saving, the server fetches only the page `<title>` (3 s timeout, 512 KiB, no local or private addresses). The server listens only on `127.0.0.1` and rejects requests from other hosts and origins.

Open **Privacidade** at the bottom of the sidebar to see what stays in the data folder, what Tino sends to Claude for the task and when Tino accesses the web. **Ver o mapa completo** opens the [privacy map](privacy-map.md).

### Where the run logs live

Every agent run (chat turn, session, author, judge, grader) appends one line to `agent-runs-YYYY-MM.jsonl` in the log folder: `.logs/` under `npm run dev`, `.cache/logs-dev/` under `npm run desktop`, and `%LOCALAPPDATA%\Tino\logs` in the installed app (override with `--log-dir` or `TINO_LOG_DIR`). `npm run usage:report` reads those files, never writes, and prints runs, mean and median tokens (input, output, cache read, cache creation) and estimated cost per run kind and model. Pass `-- --log-dir .logs` or `-- --log-dir .cache/logs-dev` to read the development folders, and `-- --month 2026-12` to read one month only. The cost is the SDK's estimate, not your subscription bill, and runs that were aborted or failed usually have no tokens recorded, so they are counted apart from the averages.

## Roadmap

| Phase | Scope | Status |
|---|---|---|
| 1. Today | Domain core, file vault, SQLite index, local server, tutor agent, evals, web UI, Electron shell | Implemented |
| 2. Memory | Separate grader, reasoning question, spaced review, concept trail and mastery, frequent mistakes, confidence calibration, topic discovery, saved interests inbox, studies as chats | Implemented |
| 3. Projects | Reading your repositories, decision journal | Planned |
| 4. Honesty | Grade disputes, weekly report, automatic replanning | Planned |
| 5. Polish | Command palette, performance | Planned |

The [detailed roadmap](roadmap.md) tracks implemented features and future ideas in Portuguese.

## Contributing

Commit conventions and what to run before each commit are in [CONTRIBUTING.md](../CONTRIBUTING.md).

## License

[MIT](../LICENSE)
