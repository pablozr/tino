<p align="center">
  <img src="docs/assets/retoma.svg" width="92" height="92" alt="Tino's Retoma bookmark">
</p>
<h1 align="center">Tino</h1>
<p align="center"><strong>A Windows study coach that turns your programming courses into a daily plan of reviews, lessons and practice.</strong></p>
<p align="center">
  <a href="https://github.com/pablozr/tino/actions/workflows/verify.yml"><img src="https://github.com/pablozr/tino/actions/workflows/verify.yml/badge.svg" alt="CI verification"></a>
  <a href="https://github.com/pablozr/tino/actions/workflows/codeql.yml"><img src="https://github.com/pablozr/tino/actions/workflows/codeql.yml/badge.svg" alt="CodeQL"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-418667" alt="MIT license"></a>
  <a href="#installing-on-windows"><img src="https://img.shields.io/badge/Windows-11-2463a6" alt="Windows 11"></a>
  <a href="https://github.com/pablozr/tino/releases"><img src="https://img.shields.io/github/package-json/v/pablozr/tino?filename=apps%2Fdesktop%2Fpackage.json&amp;label=desktop&amp;color=cd8152" alt="Latest desktop version in source"></a>
</p>
<p align="center">
  <a href="#installing-on-windows">Install</a> ·
  <a href="docs/demo-cofre-exemplo.md">Try the demo</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#development">Develop</a>
</p>

![Tino grading a distributed systems exercise and quoting the learner's explanation](docs/assets/feedback.png)

<p align="center"><em>Would a payment survive a server failure? A sample lesson in Brazilian Portuguese, with fictional data and a simulated tutor.</em></p>

## A day with Tino

1. **Start with what’s due.** Open **Today** from the system tray. Review a prerequisite, then pick up the next lesson. Some days are just for review.
2. **Explain a decision.** Choose an answer and say why. A separate grader checks your reasoning against a rubric written before you answered and quotes the evidence.
3. **Follow the trail.** See which concepts need practice, which mistakes keep coming back and where your confidence outpaces your accuracy. Ask the tutor about the lesson right there.

| Today · five minutes of review, then a lesson | Concept trail · what to work on next |
| :--- | :--- |
| [![A 25-minute plan for a distributed systems course](docs/assets/today.png)](docs/assets/today.png) | [![The path from replication to consensus and a list of recurring mistakes](docs/assets/trail.png)](docs/assets/trail.png) |

[Walk through the sample course (pt-BR)](docs/demo-cofre-exemplo.md) · [Read the user guide (pt-BR)](docs/uso.md) · [Explore grading and review](docs/technical-guide.md#grading-and-review)

## Installing on Windows

Tino runs on Windows 11. The badge above tracks the desktop version in source. Download the published version from the [v0.1.0 release page](https://github.com/pablozr/tino/releases/tag/v0.1.0); the [development instructions](#development) are for working on Tino from source.

| Package | How to start |
| :--- | :--- |
| **Installer** | Run `Tino-Setup-<version>.exe` for your Windows account, then open Tino from Start. |
| **Portable ZIP** | Extract `Tino-<version>-win.zip` into a writable folder and open `Tino.exe` there. Keep the extracted files together. |

The builds are unsigned. Windows SmartScreen may warn you and Smart App Control may block the installer. See [Windows packaging](docs/technical-guide.md#installing-on-windows) for build commands and limitations.

Tino speaks English and Brazilian Portuguese. You can switch in **Settings → Language**. The lesson, **Today** and concept trail screenshots here show the Portuguese version. The **Settings** and **Chat** ones are in English.

For the live tutor, [connect your account](#providers-and-models). The [demo (pt-BR)](docs/demo-cofre-exemplo.md) works without one.

[First steps](docs/getting-started.md) ([pt-BR](docs/primeiros-passos.md)) walks you through sign-in, your first lesson and your daily review with screenshots. If something fails, see [Troubleshooting](docs/troubleshooting.md) ([pt-BR](docs/solucao-de-problemas.md)); for what leaves your computer, see [Privacy](docs/privacy.md) ([pt-BR](docs/privacidade.md)). For keyboard-only use, the Windows Narrator and high contrast, see [Accessibility (pt-BR)](docs/acessibilidade.md).

### Update and uninstall

- **Installed app.** In builds with automatic updates, Tino checks on launch and every four hours. It downloads in the background and installs when you choose **Quit** in the tray icon with **Board** or **Settings** open. Closing the window only hides Tino, and quitting from another screen such as **Today** leaves the update pending. If you’re studying, a save is in progress or Tino can’t identify the current screen, installation waits for a later exit.
- **Portable ZIP.** Follow the update notice to Releases. Quit Tino and replace the application folder with the newly extracted copy.
- **Remove Tino.** Go to **Windows Settings → Apps → Installed apps → Tino → Uninstall**, or delete the portable application folder. Your study files stay in `Documents\Tino`.

## Providers and models

**Claude is the default.** Codex is a [chat-only pilot (pt-BR)](docs/adr/0027-provedores-de-modelo.md), off by default. Signing in to Codex alone won’t enable the pilot.

Open **Settings → Providers** to check your connection. If you need to sign in, install the tool for your provider and run its command in PowerShell; Tino shows the exact command for Codex, pointing to the isolated pilot profile. Tino uses that account login and never asks for your password.

| Provider | Install | Run | Sign in with |
| :--- | :--- | :--- | :--- |
| Claude | [Claude Code](https://claude.com/claude-code) | `claude auth login` | Your Claude account |
| Codex (pilot) | Codex CLI | `$env:CODEX_HOME = "$env:LOCALAPPDATA\Tino\codex-pilot"; codex login` | Your ChatGPT account |

Codex uses the isolated profile `%LOCALAPPDATA%\Tino\codex-pilot`, and the command in **Providers** always points to it, even if you change the preference folder. Plain `codex login` signs in to the default Codex profile and doesn't sign in the pilot.

Back in **Providers**, select **Check sign-in**. In **Chat**, the picker next to the message box saves your preferred provider, model and effort level. The options depend on the provider and model.

By default, chat uses the configured Claude model. To apply your saved preference, start the server with `VITE_TINO_ENGINE_PICKER=1`. The Codex pilot must also be enabled to use Codex. Check the timestamp next to a reply to see which provider and model answered.

| Check your account in Settings | Choose a model in chat |
| :--- | :--- |
| ![Settings in English with the Language options, Providers showing the Not connected status and sign-in steps for Claude and Codex, and About showing Tino 0.1.0 with the Installer badge, Check for updates, and the buttons to open the courses and logs folders](docs/design/prints/providers/providers.png) | ![Chat picker with Claude selected, Codex marked In testing, model Sonnet 5.5 and effort set to Default](docs/design/prints/providers/model-picker.png) |

## How it works

The Electron app starts a local server. Your Markdown and JSON files are the source of truth. Tino can rebuild its search index from them.

```mermaid
flowchart LR
  subgraph PC["Your Windows PC"]
    direction LR
    D["Desktop · Electron"] -->|opens| W["Study view · React"]
    D -->|starts| S["Local server"]
    W <-->|localhost| S
    S <--> V["Vault · Markdown + JSON"]
    S --> I[("SQLite search index")]
    S <--> A["Tutor tools"]
  end
  A <-->|task context| C["Claude or Codex (chat pilot)"]
  classDef study fill:#30241d,stroke:#d4895a,color:#fff4eb
  classDef files fill:#17372e,stroke:#79b99c,color:#effff8
  class D,W,S,A study
  class V,I files
```

[Architecture and packages](docs/technical-guide.md#architecture) · [Tutor tools](docs/technical-guide.md#how-the-tutor-uses-tools) · [Design decisions](docs/technical-guide.md#key-decisions)

## Privacy

Courses, answers and conversations live on your computer. The index, logs, provider preference and language live under `%LOCALAPPDATA%\Tino` by default. You can open the study files in a text editor.

**The live tutor uses an online service.** The provider handling a task receives the context it needs, which can include messages, answers, progress and lesson excerpts. Search and saved link previews also access the web. Open **Privacy** in the sidebar or read the [privacy map](docs/privacy-map.md) ([pt-BR](docs/mapa-privacidade.md)).

Short answers to common questions about accounts, offline use, updates and your data are in the [FAQ](docs/faq.md) ([pt-BR](docs/perguntas-frequentes.md)).

## Development

From a checkout on Windows 11 with Node.js 24.15 or later, start the simulated tutor with these commands.

```sh
npm ci
npm run dev:fake
```

| Command | Purpose |
| :--- | :--- |
| `npm run desktop` | Build and open the Electron app. |
| `npm run verify` | Check types, dependencies, tests, builds and server startup. |
| `npm run dist` | Build the Windows installer locally. |

[All commands](docs/technical-guide.md#getting-started) · [Evaluation status](docs/technical-guide.md#evals) · [Contributing (pt-BR)](CONTRIBUTING.md)

## Roadmap

Daily sessions and long-term review are in place. See the [roadmap (pt-BR)](docs/roadmap.md) for project-based study, progress reports and planned improvements.

## License

[MIT](LICENSE)
