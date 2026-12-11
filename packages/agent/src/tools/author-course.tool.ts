import { courseIdSchema } from "@tino/core";
import { z } from "zod";
import { authorCourse } from "../agents/author/run-authoring.ts";
import { defineTool } from "./tool-spec.ts";

export const authorCourseTool = defineTool({
  name: "author_course",
  description: "Cria um curso novo com o outline das aulas (leva de 30 s a 2 min). As aulas são escritas depois, uma a uma, com author_lesson. Em brief, diga o tema, a meta do aluno e o nível.",
  shape: { courseId: courseIdSchema, brief: z.string().min(1).max(2000) },
  readOnly: false,
  run: (input, ctx) => authorCourse(ctx, input),
});
