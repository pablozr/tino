import { courseIdSchema, lessonIdSchema } from "@tino/core";
import { z } from "zod";
import { authorLesson } from "../authoring/run-authoring.ts";
import { defineTool } from "./tool-spec.ts";

export const authorLessonTool = defineTool({
  name: "author_lesson",
  description: "Escreve e grava uma aula nova num curso existente (leva de 30 s a 2 min). Use um id do outline (NN-assunto) que ainda não foi escrito. Em brief, diga o foco da aula e o que o aluno já sabe.",
  shape: { courseId: courseIdSchema, lessonId: lessonIdSchema, brief: z.string().min(1).max(2000) },
  readOnly: false,
  run: (input, ctx) => authorLesson(ctx, input),
});
