# Getting started

[Português](primeiros-passos.md)

In a few minutes you sign in to Claude, create your first course in the chat and do your daily review. The examples below use a sample subject and daily time. Use your own.

## 1. Sign in to Claude

Tino uses the Claude Code sign-in from your subscription. The first time, open Terminal and run:

```bash
claude auth login
```

Sign in with your subscription account and come back to Tino. If you have signed in before, you can skip this step.

In **Settings → Providers**, choose **Check sign-in**. In the chat, the picker saves your choice of provider, model and effort. By default, the chat uses the configured Claude model. To apply the saved choice, start the server with `VITE_TINO_ENGINE_PICKER=1`. To use Codex, also turn on the pilot, which covers only the chat and is off by default. See [Providers and models](../README.md#providers-and-models).

## 2. Say what you want to study and how much time you have each day

In the message box, write the subject and the time you have each day. For example: "I want to learn distributed systems. I have 20 minutes a day." The clearer the subject and the time, the better the plan.

## 3. Your first course starts in the chat

Send the message. The tutor sets up your first course, chooses where to begin and gets your first session ready. Answer the questions it asks. The course appears in the sidebar, and the next steps are on the Today screen.

## 4. See your day on the Today screen

Open **Today**. The day's session shows how long it will take and the order: first the review, then the next lesson. Choose **Start**.

If you don't have a course yet, Today explains that your first course starts in the chat, and the **Create my first course** button takes you there.

## 5. Do your daily review

The review brings back cards from what you have already learned. Choose an answer and say how sure you are. Tino checks the answer and shows a summary of the day at the end.

That's it. The next day, Today shows your next session.

To use Tino with only the keyboard, with Windows Narrator or with high contrast, see [Accessibility (in Portuguese)](acessibilidade.md).
