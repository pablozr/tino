# Frequently asked questions

[Português](perguntas-frequentes.md)

Short answers to the most common questions. Each answer points to the page with the details. Some of those pages exist only in Portuguese.

## Do I need an account to use Tino?

For the real tutor, yes: Tino uses the Claude Code sign-in from your subscription. In the pilot, the chat can also use Codex, with a ChatGPT account. The [demo (in Portuguese)](demo-cofre-exemplo.md), with made-up data and a fake tutor, works without an account.

## Does Tino cost anything?

No. Tino is free and open source, under the MIT license. It has no account, subscription or charges of its own: the tutor uses the Claude subscription you already have or, in the pilot, your ChatGPT account. The [demo (in Portuguese)](demo-cofre-exemplo.md) works without an account.

## Does Tino work offline?

The tutor, grading and research use the model over the internet. Multiple-choice answers are checked on your own computer. Without a connection, updates don't download either, and Tino tries again at the next check. Your courses stay on your computer. [Troubleshooting (in Portuguese)](solucao-de-problemas.md#a-atualização-falhou)

## Where are my courses stored?

In `C:\Users\<your user name>\Documents\Tino`, outside the program folder. The index, the logs, the provider choice and the language are in `%LOCALAPPDATA%\Tino`. [Privacy (in Portuguese)](privacidade.md#o-que-fica-só-no-computador)

## How do I change the language?

In **Settings**, under **Language**, choose **Português** or **English**. The screens change right away. Courses, lessons and chats you already have stay in the language they were written in.

## How do I uninstall Tino?

If you used the installer, open **Windows Settings → Apps → Tino** and choose **Uninstall**. If you used the portable zip, delete the program folder. Either way, your courses stay: courses, lessons, reviews and chats remain in your vault folder. [Update and uninstall (in Portuguese)](uso.md#atualizar-e-desinstalar)

## How does Tino update itself?

In a version with the updater, the installed app checks when it opens and every 4 hours, downloads in the background and installs when you leave through **Quit** while the **Board** or **Settings** is open. If an attempt fails, it tries again at the next check. The portable zip only tells you about the new version. These notices, the regular checks and the new attempts work only in versions that already include the updater; in earlier ones, download the new installer. [Update and uninstall (in Portuguese)](uso.md#atualizar-e-desinstalar)

## Windows says the app isn't safe. What now?

Tino isn't digitally signed, so SmartScreen may show a warning. If you downloaded it from the official repository, you can continue. With Smart App Control on, the installer is blocked: use the portable zip. [Troubleshooting (in Portuguese)](solucao-de-problemas.md#o-windows-avisa-ou-bloqueia-o-app)

## The app doesn't open or says the port is in use

Close the program that uses the port and choose **Try again**. If Tino failed to start, leave through **Quit** on the icon near the clock and open Tino again. [Troubleshooting (in Portuguese)](solucao-de-problemas.md#o-app-não-abre-ou-avisa-que-a-porta-está-ocupada)

## Is my data sent over the internet?

Only what the task needs goes to Claude or Codex: your message, up to 12 recent chat messages and the task's context. The whole vault is never sent. The logs don't contain the text of your courses, and Tino sends no telemetry by default. [Privacy (in Portuguese)](privacidade.md)

## What are a course, a lesson and a session?

A **course** is the subject you are learning; a **lesson** is one unit of the course; a **session** is one day's activities. The [glossary](glossary.md) explains every term.

## Which provider and model am I using?

In **Settings**, the **Providers** section shows the status of each one. The picker for provider, model and effort is in the chat's message box, and your choice is saved. [Usage (in Portuguese)](uso.md)

## How do I get Narrator to read formulas?

Formulas are drawn in MathML, and Narrator reads the structure, not the LaTeX. [Reading and writing formulas in lessons (in Portuguese)](uso.md#ler-e-escrever-fórmulas-nas-aulas)

## Where are the logs?

The technical usage logs are in `%LOCALAPPDATA%\Tino\logs`; the server diagnostics are in `%APPDATA%\Tino\diagnostics`. Both hold only technical data, without the text of your courses. The rotating diagnostic log exists only in versions that include it. [Privacy (in Portuguese)](privacidade.md#os-logs-não-têm-conteúdo-de-estudo) and [Troubleshooting (in Portuguese)](solucao-de-problemas.md#onde-ficam-os-estudos-e-os-logs)

## How do I begin?

The [Getting started](getting-started.md) guide shows how to sign in to Claude, and walks you through the first chat, the first course, the Today screen and the daily review.
