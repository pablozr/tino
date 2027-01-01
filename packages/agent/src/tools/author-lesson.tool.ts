import { courseIdSchema, lessonIdSchema } from "@tino/core";
import { z } from "zod";
import { authorLesson } from "../agents/author/run-authoring.ts";
import { defineTool } from "./tool-spec.ts";

export const authorLessonTool = defineTool({
  name: "author_lesson",
  description: "Grava uma aula em curso existente (alguns minutos). Use o id planejado ainda não escrito ou o próximo NN-assunto livre para acrescentar ao fim do plano. Só use o título exato do plano em brief quando o pedido se restringir ao plano. Na dúvida, diga o foco e o que o aluno já sabe.",
  shape: { courseId: courseIdSchema, lessonId: lessonIdSchema, brief: z.string().min(1).max(2000) },
  readOnly: false,
  run: (input, ctx) => authorLesson(ctx, input),
});
