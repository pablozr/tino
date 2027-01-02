# Privacy

[Português](privacidade.md)

Your courses stay on your computer. Only what the task needs goes to the model you chose: Claude or, in the pilot, Codex.

## What stays only on your computer

- **Courses.** By default, they are in `C:\Users\<your user name>\Documents\Tino`: courses, lessons, profile, plan, progress, reviews and chats. This folder is outside the program folder, so updating or uninstalling Tino doesn't delete what you studied.
- **Index.** It is in `%LOCALAPPDATA%\Tino\index`. It is an SQLite copy, used for search and history, and can be rebuilt from your courses.
- **Backups.** A daily copy of the courses folder is kept in `%LOCALAPPDATA%\Tino\backups`, with everything in it, chats included. Deleting something from your courses doesn't delete it from existing copies: they leave through rotation (7 daily, 4 weekly and, of those taken before a restore, at least all from the last 7 days and 5 older ones), and larger copies are kept if the folder shrinks a lot. To erase them right away, delete the `backups` folder. Uninstalling the app doesn't remove it.
- **Usage logs.** They are in `%LOCALAPPDATA%\Tino\logs` and hold only technical usage data, without the text of your courses.
- **App diagnostics.** They are in `%APPDATA%\Tino\diagnostics`, in the `server.log` file. It records the time in UTC, the state of the local server and the technical reason when the screen crashes or freezes, such as `renderer unresponsive` or `renderer crashed`. Tino keeps up to five files of 1 MB each, counting the current one, and they don't hold your messages, passwords or course content.
- **Preferences.** The chosen provider and the language are in two small files in `%LOCALAPPDATA%\Tino`.
- **Codex pilot profile.** The pilot's sign-in lives in `%LOCALAPPDATA%\Tino\codex-pilot`, separate from the default Codex profile. The pilot login command is the one shown in **Settings → Providers**; Tino doesn't read or copy that sign-in.
- **Screen and local server.** The screen talks to a server on your own computer, at `127.0.0.1`. Tino doesn't sync the whole folder with any service.

In the installed app, **Settings → About** has **Open courses folder** and **Open logs folder**; the second button opens the diagnostics folder.

If you put the courses folder in a sync or backup service, that service may copy the files on its own.

With Claude, you sign in through Claude Code. In the Codex pilot, the sign-in is the one from your ChatGPT account, in the isolated profile `%LOCALAPPDATA%\Tino\codex-pilot`, using the command shown in **Settings → Providers** (for example, `$env:CODEX_HOME = "$env:LOCALAPPDATA\Tino\codex-pilot"; codex login` in PowerShell). Plain `codex login` signs in to the default Codex profile and doesn't sign in the pilot. Tino doesn't store your password or an API key: it uses the sign-in in that profile.

## What goes to Claude or Codex

In each chat, Tino sends the model:

- your message;
- up to 12 recent messages from that chat;
- in the general chat, while today's is still short, up to 6 messages from the end of the last day you chatted;
- in the general chat, the progress of the course in focus and, if you chose a direction in **Direction**, its title, your answers about work, goal, what weighs most and weekly minutes, and the trial; the region and the post text are not sent;
- the context of the task, such as the current course, the current lesson, saved links, excerpts from your history and recurring mistakes.

When the answer needs more data, the tutor reads the local files through tools. In that case, the model also receives your profile, the plan, the text of a lesson it looks up, including the exercise and the answer key when it is time for them, the answer you already sent with its grade and grading, and search results with title, excerpt and relative path. The whole courses folder is never sent.

If you ask for research, the search terms and the pages visited go to the web. The same happens, without you asking, when Tino writes a lesson on something that changes, such as a law, a price or a tool version. Looking up the title of a saved link also contacts the public site. To tell you about new versions of Claude Code and Codex, Tino queries the public npm registry without sending any of your data.

In **Direction**, research starts only when you click **Research**. Claude receives today's date and the texts the screen shows you to check: what you do, what you want to change, what matters most, the minutes per week and, if you fill them in, the region and the text of a post. Claude uses them to search and open pages on the web, so parts of what you wrote may appear in the search terms. Your profile isn't part of the research. Tino refuses text that contains an email address, but it can't recognize names of people or companies: remove them before you start. **See what changed** also sends a summary of the previous direction: the date, the options, the one you chose and the source addresses. The screen shows that summary first. If you choose a direction, the course is created like any other, and that step sends your profile to Claude.

In the Codex pilot, only the chat can use Codex. It receives the same chat context, runs with reading tools and without web search, and uses the sign-in from your ChatGPT account. The other tasks stay with Claude.

Tasks outside the chat also send what they need. Creating a session uses the state of your courses. Creating a course or a lesson uses your profile, the plan and the material from earlier lessons. Grading a written answer uses the question, the context, the criteria and your answer, plus the recurring error patterns from the course, up to 30 labels. When the exercise has a question about your reasoning and you answer it, the grader also receives the steps in your reasoning, the question asked and your second answer; if you skip the question, the grader isn't called again. The second answer doesn't change the grade. Checking a multiple-choice answer happens on your own computer.

## The logs have no course content

The usage logs hold technical data: the agent's role, model, prompt version, tokens, estimated cost, time, tool names, the size of the results and the outcome. They don't hold the text of your messages, lessons, answers or prompts, or the content of the tools' arguments or results. The app diagnostics don't hold that content either: only the time, the state of the server and the technical reason for a screen failure.

## Telemetry

Tino sends no telemetry by default.

Langfuse is not part of this version of Tino. There is an open proposal in PR #67, outside the app.

## Where to check

The [privacy map](privacy-map.md) lists each type of data with the code files that show when it stays on the computer and when it leaves.
