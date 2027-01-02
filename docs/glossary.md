# Tino glossary

The words the English interface uses, in plain language. Each word means the same thing on every screen. The Portuguese term comes from the [Portuguese glossary](glossario.md), and folders and files keep their Portuguese names in both languages.

| Term | In Portuguese | What it means |
| --- | --- | --- |
| **Course** | Estudo, Curso | The subject you chose to learn, with a name and a daily time. It starts in the chat with the tutor. English uses one word where Portuguese has two. |
| **Lesson** | Aula | One unit of a course, with an explanation, an example, an exercise and a check. |
| **Session** | Sessão | One day's activities: the reviews that are due and the next lesson. |
| **Review** | Revisão | Going back to cards you have already studied, at intervals that grow when you answer correctly. |
| **Card** | Cartão | One review question, either multiple choice or written. |
| **Learning path** | Trilha | The course's lessons in the order of the plan, in the middle of the course screen. |
| **Map** | Mapa | The concepts in each lesson and what each one needs, shown when you open a lesson in the path. |
| **Evidence** | Prova | What your answers show you know about a lesson: no evidence, incomplete evidence, proven, time to review or wrong last time. Completing a lesson isn't evidence. |
| **Plan** | Plano | The week-by-week outline of a course, written by the tutor. |
| **Tutor** | Orientador | The agent that talks with you, runs the first interview, makes the plan and writes the lessons. |
| **Provider** | Provedor | The AI service that answers in Tino: Claude or Codex. Tino never asks for or stores its password. |
| **Model** | Modelo | The provider's version chosen to answer, such as a Sonnet or a GPT. |
| **Effort** | Esforço | How much the model may think before it answers: default, low, medium or high. |
| **Sign-in** | Login | Entering your provider account through its official program on your computer. |
| **Courses folder** | Pasta dos estudos | The folder on your computer that holds your courses, progress and chats. Technical documents and the code call it the **vault**. |
| **Saved** | Guardado | A link or an idea you kept to look at later. |
| **Direction** (screen) | Rumo | The screen that shows where you are heading: your focus, the researched direction with its sources, your week and what is left to decide. It replaced **Saved** (Guardados), which technical documents and the code call the **board**. |
| **Direction** | Direção | A study path the research recommends, with sources, arguments against it and a 7 to 14 day trial. |
| **Now** | Agora | The home screen: what to do now, why, and one button to start. The address and the code call it **today**. |
| **Focus** | Foco | The course your next lesson comes from. Only one course is in focus at a time. |

## For people writing screens

- Each area keeps its texts in a `messages.ts` with `pt` and `en`. The type of `en` is `typeof pt`, so a missing phrase fails the type check.
- Use sentence case, "you", contractions and short sentences.
- Dates follow `en-US`: "Monday, November 30", "Nov 30" and "9:14 PM".
