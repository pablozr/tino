import { courseIdSchema, formatLessonMarkdown, lessonIdSchema } from "@tino/core";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

export const readLessonTool = defineTool({
  name: "read_lesson",
  description: "Lê uma aula escrita (texto completo, exercício e gabarito) para conversar sobre ela com o aluno.",
  shape: { courseId: courseIdSchema, lessonId: lessonIdSchema },
  readOnly: true,
  async run({ courseId, lessonId }, ctx) {
    const read = await ctx.vault.readLesson({ courseId, lessonId });
    if (!read.ok) return toolError("not_found", "Confira os ids com read_study_state; só aulas escritas podem ser lidas.", [{ message: read.error.message }]);
    return toolOk(`# ${ctx.vault.lessonFilePath({ courseId, lessonId })}\n\n${formatLessonMarkdown(read.value)}`);
  },
});
