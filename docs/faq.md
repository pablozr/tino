# Frequently asked questions

[Português](perguntas-frequentes.md)

Short answers to the most common questions. Each answer points to the page with the details. Some of those pages exist only in Portuguese.

## Do I need an account to use Tino?

For the real tutor, yes: Tino uses the Claude Code sign-in from your subscription. In the pilot, the chat can also use Codex, with a ChatGPT account. The [demo (in Portuguese)](demo-cofre-exemplo.md), with made-up data and a fake tutor, works without an account.

## Does Tino cost anything?

No. Tino is free and open source, under the MIT license. It has no account, subscription or charges of its own: the tutor uses the Claude subscription you already have or, in the pilot, your ChatGPT account. The [demo (in Portuguese)](demo-cofre-exemplo.md) works without an account.

## Does Tino work offline?

Partly. Your courses stay on your computer, so without a connection you can still open Tino, see **Now** and read your lessons. Multiple-choice answers are also checked on your computer. The tutor, the grading of written answers, research and updates need a connection. In the chat, you can keep writing: your draft is kept, and you send it yourself when the connection is back. Tino looks for updates again at the next check. [Troubleshooting updates](troubleshooting.md#the-update-failed)

## Where are my courses stored?

In `C:\Users\<your user name>\Documents\Tino`, outside the program folder. The index, the usage logs, the provider choice and the language are in `%LOCALAPPDATA%\Tino`. The app diagnostics are in `%APPDATA%\Tino\diagnostics`. [Privacy](privacy.md#what-stays-only-on-your-computer)

## How do I change the language?

In **Settings**, under **Language**, choose **Português** or **English**. The screens change right away. Courses, lessons and chats you already have stay in the language they were written in.

## How do I uninstall Tino?

If you used the installer, open **Windows Settings → Apps → Tino** and choose **Uninstall**. If you used the portable zip, delete the program folder. Either way, your courses stay: courses, lessons, reviews and chats remain in the courses folder. [Update and uninstall (in Portuguese)](uso.md#atualizar-e-desinstalar)

## How does Tino update itself?

In a version with the updater, the installed app checks when it opens and every 4 hours, downloads in the background and installs when you leave through **Quit** while **Direction** or **Settings** is open. When it is ready, a pop-up offers **Update now**: Tino closes and opens again already updated, and any text you haven't sent is lost. If a reply or a save is in progress, it asks you to wait and try again. **Later** hides the notice until the next time you open the app. If an attempt fails, it tries again at the next check. To check yourself, choose **Check for updates** in **Settings → About**; if it says "Couldn't check for updates. Try again.", check your connection and try again. The portable zip only tells you about the new version. These notices, the regular checks and the new attempts work only in versions that already include the updater; in earlier ones, download the new installer. [Update and uninstall (in Portuguese)](uso.md#atualizar-e-desinstalar)

## Windows says the app isn't safe. What now?

Tino isn't digitally signed, so SmartScreen may show a warning. If you downloaded it from the official repository, you can continue. With Smart App Control on, the installer is blocked: use the portable zip. [Troubleshooting](troubleshooting.md#windows-warns-about-the-app-or-blocks-it)

## The app doesn't open or says the port is in use

Close the program that uses the port and choose **Try again**. If the server stops or the port is in use, the Tino icon near the clock also offers **Try to reconnect the server**. If Tino failed to start, leave through **Quit** on the icon near the clock and open Tino again. [Troubleshooting](troubleshooting.md#the-app-doesnt-open-or-says-the-port-is-in-use)

## Is my data sent over the internet?

Only what the task needs goes to Claude or Codex: your message, up to 12 recent chat messages, in the general chat up to 6 from the last day you chatted, and the task's context. To grade a written answer, Tino sends the question, the criteria, your answer and, when there are any, the error patterns from your studies. If you answer the follow-up question about your reasoning, Tino also sends that question, the steps in your reasoning and your second answer. The whole courses folder is never sent. The logs don't contain the text of your courses, and Tino sends no telemetry by default. [Privacy](privacy.md)

## What are a course, a lesson and a session?

A **course** is the subject you are learning; a **lesson** is one unit of the course; a **session** is one day's activities. The [glossary](glossary.md) explains every term.

## Which provider and model am I using?

In **Settings**, the **Providers** section shows the status of each one. The picker for provider, model and effort is in the chat's message box, and your choice is saved and applies from the next message. Until you choose, the chat uses the configured Claude model. To see which provider and model answered, check the timestamp next to the reply. [Getting started](getting-started.md) and [Usage (in Portuguese)](uso.md)

## How do I get Narrator to read formulas?

Formulas are drawn in MathML, and Narrator reads the structure, not the LaTeX. [Reading and writing formulas in lessons (in Portuguese)](uso.md#ler-e-escrever-fórmulas-nas-aulas)

## Where are the logs?

The technical usage logs are in `%LOCALAPPDATA%\Tino\logs`; the app diagnostics, which record the state of the local server and why a window stopped responding or closed, are in `%APPDATA%\Tino\diagnostics`. Both hold only technical data, without the text of your courses. The rotating diagnostic log exists only in versions that include it. In the installed app, **Open logs folder** in **Settings → About** opens the diagnostics folder. [Privacy](privacy.md#the-logs-have-no-course-content) and [Troubleshooting](troubleshooting.md#where-your-courses-and-logs-are)

## How do I begin?

The [Getting started](getting-started.md) guide shows how to sign in to Claude, and walks you through the first chat, the first course, the Now screen and the daily review.
