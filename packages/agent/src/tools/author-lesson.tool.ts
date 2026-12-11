import { courseIdSchema, lessonIdSchema } from "@tino/core";
import { z } from "zod";
import { authorLesson } from "../agents/author/run-authoring.ts";
import { defineTool } from "./tool-spec.ts";

export const authorLessonTool = defineTool({
  name: "author_lesson",
  description: "Escreve e grava uma aula nova num curso existente (leva de 30 s a 2 min). Use um id do outline ainda não escrito ou, para assunto novo, o próximo número livre (NN-assunto); a aula nova entra no fim do outline. Em brief, diga o foco da aula e o que o aluno já sabe.",
  shape: { courseId: courseIdSchema, lessonId: lessonIdSchema, brief: z.string().min(1).max(2000) },
  readOnly: false,
  run: (input, ctx) => authorLesson(ctx, input),
});
