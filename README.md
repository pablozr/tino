# Tino

[![verify](https://github.com/pablozr/tino/actions/workflows/verify.yml/badge.svg)](https://github.com/pablozr/tino/actions/workflows/verify.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A personal study coach for Windows that plans a daily programming session and tutors through your Claude subscription.

> Status: early development. Phase 1 is in progress, and only the `core` and `vault` packages exist as working code. There is no runnable app yet.

## What it is

Tino lives in the system tray. Once a day it assembles a short session (a quick recall question about the previous lesson, then the next lesson) and lets you talk to a tutor that reads your courses and progress. Courses, lessons and progress are plain `.md` and `.json` files in a data folder, so they stay readable and portable.

The screens are designed but not built yet. The approved design mockups are static HTML files in [`docs/design/mockups`](docs/design/mockups).

## Why it exists

- Keep a study routine going without having to decide what to do each day.
- Exercises that do not require typing code: decide, predict, review, explain and specify, each with a rubric fixed before you answer.
- A tutor that is honest about your progress instead of flattering you.

These are goals, not shipped features.

## Features by phase

| Phase | Scope | Status |
|---|---|---|
| 1. Today | Domain core, file vault, local server, tutor agent, evals, web UI, Electron shell | In progress |
| 2. Memory | Separate grader, spaced review, inbox that becomes a course | Planned |
| 3. Projects | Reading your repositories, decision journal | Planned |
| 4. Honesty | Grade disputes, weekly report, automatic replanning | Planned |
| 5. Polish | Command palette, performance | Planned |

Phase 1 breakdown:

| Component | Status |
|---|---|
| `core`: course and lesson format, daily session, progress, board derivation, tutor and API contracts | Done |
| `vault`: safe paths, atomic writes, course, session, progress, profile and conversation storage, file watcher | Done |
| Local server (Express 5) | Planned |
| Tutor agent (Claude Agent SDK) | Planned |
| Agent evals | Planned |
| Web UI | Planned |
| Desktop shell (Electron) | Planned |
| SQLite index derived from the files (a rebuildable cache, files stay the source of truth) | Planned |

Only the `core` and `vault` rows have code and tests in this repository today.

## Architecture

```mermaid
flowchart LR
  shell["Desktop shell (Electron)"] --> web["Web UI"]
  web -->|HTTP| server["Local server"]
  server --> core
  server --> vault
  server --> agent
  agent --> core
  vault --> core
  vault --> data[("Data folder (.md / .json)")]
  agent -->|Agent SDK| cc["Claude Code subprocess"]
```

Layer rules:

- `core` is pure: no I/O, no imports from other packages, no Node built-ins.
- `vault`, `agent` and `server` depend on `core`; `vault` and `agent` do not depend on each other or on `server`.
- Only `vault` touches the data folder.
- `web` imports only types from `core`; the desktop shell knows nothing about the domain.

The rules are enforced by machine: [dependency-cruiser](https://github.com/sverweij/dependency-cruiser) checks the import graph, `scripts/check-purity.ts` checks the purity rules (for example, exported types live only in `core`), and the `verify` workflow runs both on every push and pull request.

## Key decisions

The architecture decision records are written in Portuguese.

| ADR | Decision |
|---|---|
| [0001](docs/adr/0001-casca-electron.md) | The app shell is Electron |
| [0002](docs/adr/0002-servidor-em-processo-separado.md) | The local server runs in a separate process from the shell |
| [0003](docs/adr/0003-agente-pela-assinatura.md) | The agent uses the Agent SDK, authenticated through the subscription |
| [0004](docs/adr/0004-vault-arquivos-como-fonte-da-verdade.md) | Files are the source of truth, accessed only through `vault` |
| [0005](docs/adr/0005-camadas-e-portas-no-core.md) | Layered monorepo with ports defined in `core` |
| [0006](docs/adr/0006-corretor-isolado.md) | The grader is isolated from the chat |
| [0007](docs/adr/0007-arquivos-puros-por-assunto.md) | Pure files, grouped by subject |

The full product design (in Portuguese) is in [`docs/superpowers/specs`](docs/superpowers/specs/2026-11-29-orientador-de-estudos-design.md).

## Getting started

Requirements: Windows 11 and Node 24 (`>=24.12`). Running the tutor will additionally need Claude Code installed and logged in, but there is no runnable app yet.

```
npm install
npm run verify
```

`npm run verify` runs typecheck, the layer checks, the tests and the build. Right now that covers `core` and `vault`.

## Data and privacy

User data (courses, progress, conversations) is never versioned. Use `dados/` during development and `Documents/Tino` in normal use; `dados/` is git-ignored. Test fixtures are fictional.

## Repository layout

```
packages/core     pure domain: formats, rules, schemas, ports
packages/vault    file-based storage behind the vault port
packages/agent    tutor agent (placeholder)
packages/server   local server (placeholder)
apps/web          web UI (placeholder)
apps/desktop      Electron shell (placeholder)
docs/adr          architecture decision records
docs/design       design mockups
scripts           repository checks (layers, purity, commit messages)
spike             throwaway prototypes from Phase 0
```

## Contributing

Commit conventions and the pre-commit checklist are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Roadmap

Ideas approved for after the Phase 1 core (concept graph, spaced review, skills, an MCP server for use outside the app) are listed in [`docs/roadmap.md`](docs/roadmap.md), in Portuguese.

## License

[MIT](LICENSE)
