import { courseIdSchema, lessonIdSchema, publicExerciseSchema } from "@tino/core";
import { z } from "zod";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

export const readLessonTool = defineTool({
  name: "read_lesson",
  description: "Lê um trecho de uma aula escrita com referência ao arquivo. Escolha a seção conforme a pergunta. Peça o gabarito com includeAnswers só depois de o aluno responder.",
  shape: {
    courseId: courseIdSchema,
    lessonId: lessonIdSchema,
    section: z.enum(["overview", "explanation", "example", "exercise", "check", "cards"]).default("explanation")
      .describe("Dados da aula, explicação, exemplo, exercício, checagem ou cartões, respectivamente."),
    offset: z.number().int().nonnegative().default(0).describe("Use o próximo offset informado para continuar na mesma seção."),
    includeAnswers: z.boolean().default(false).describe("Inclui respostas e rubricas quando necessárias, após a resposta do aluno."),
  },
  readOnly: true,
  async run({ courseId, lessonId, section, offset, includeAnswers }, ctx) {
    const read = await ctx.vault.readLesson({ courseId, lessonId });
    if (!read.ok) return toolError("not_found", "Confira os ids com read_study_state; só aulas escritas podem ser lidas.", [{ message: read.error.message }]);

    const { title, summary, objective, prerequisites, minutes, concepts, explanation, example, exercise, check, cards } = read.value;
    let content: string;
    switch (section) {
      case "overview":
        content = JSON.stringify({ summary, objective, prerequisites, minutes, concepts });
        break;
      case "explanation":
        content = explanation;
        break;
      case "example":
        content = example;
        break;
      case "exercise":
        content = JSON.stringify(includeAnswers ? exercise : publicExerciseSchema.parse(exercise));
        break;
      case "check":
        if (!check) return toolError("not_found", "Esta aula não tem checagem.");
        content = includeAnswers ? JSON.stringify(check) : check.question;
        break;
      case "cards":
        if (!cards?.length) return toolError("not_found", "Esta aula não tem cartões próprios. Confira a seção check para a checagem.");
        content = JSON.stringify(includeAnswers ? cards : cards.map(({ rubric: _rubric, ...card }) => card));
        break;
    }

    // O modo Unicode mantém um caractere suplementar inteiro no fim do trecho.
    const excerpt = content.slice(offset).match(/^[\s\S]{1,1400}/u)?.[0];
    if (excerpt === undefined) return toolError("invalid_input", "Offset fora da seção. Use 0 ou o valor indicado no trecho anterior.");
    const nextOffset = offset + excerpt.length;
    const continuation = nextOffset < content.length ? `\n\nPara continuar, mantenha a seção e includeAnswers e use offset: ${nextOffset}.` : "";
    return toolOk(`# cursos/${courseId}/${lessonId}.md\n${title} · ${section}\n\n${excerpt}${continuation}`);
  },
});
