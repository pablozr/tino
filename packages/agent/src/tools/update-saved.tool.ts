import { applySavedUpdate, savedIdSchema, savedUpdateSchema } from "@tino/core";
import type { AgentAction } from "@tino/core";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

const CREATE_FIRST = "Crie antes com author_lesson ou author_course e use o caminho devolvido em ref.";

export const updateSavedTool = defineTool({
  name: "update_saved",
  description:
    "Atualiza um guardado aberto: troca o título, liga a um curso (courseId) ou o resolve com status lesson (aula criada), course (curso criado) ou discarded, sempre com o ref devolvido por author_* quando for aula ou curso. Só depois que o aluno aceitar o destino; resolvido é definitivo.",
  shape: { id: savedIdSchema, ...savedUpdateSchema.shape },
  readOnly: false,
  async run({ id, ...update }, ctx) {
    return ctx.serialize(async () => {
      const item = (await ctx.vault.listSaved()).find((candidate) => candidate.id === id);
      if (item === undefined) return toolError("not_found", "Confira o id do guardado em read_study_state.");
      if (item.status !== "open") return toolError("conflict", "O guardado já foi resolvido e não muda mais.");

      const { courses } = await ctx.vault.listCourses();
      if (update.courseId && !courses.some((c) => c.id === update.courseId)) {
        return toolError("not_found", "Esse curso não existe. Confira os ids com read_study_state.", [{ path: "courseId", message: update.courseId }]);
      }
      const [, refCourseId, refFile] = update.ref?.split("/") ?? [];
      const refCourse = courses.find((c) => c.id === refCourseId);
      if (update.status === "course" && refCourse === undefined) return toolError("precondition_failed", CREATE_FIRST, [{ path: "ref", message: "o curso não existe" }]);
      if (update.status === "lesson" && !refCourse?.lessons.some((l) => `${l.id}.md` === refFile)) {
        return toolError("precondition_failed", CREATE_FIRST, [{ path: "ref", message: "a aula não existe" }]);
      }

      const next = applySavedUpdate(item, update, ctx.now());
      if (!next.ok) return toolError("invalid_input", "Corrija os campos abaixo e chame a ferramenta de novo.", next.error);
      await ctx.vault.writeSaved(next.value);

      const base = { target: "saved", label: next.value.title } as const;
      const action: AgentAction =
        update.status === "lesson" && refCourse
          ? { ...base, verb: "resolved", detail: "virou aula", link: { screen: "lesson", courseId: refCourse.id, lessonId: refFile!.replace(/\.md$/, "") } }
          : update.status === "course"
            ? { ...base, verb: "resolved", detail: "virou curso" }
            : update.status === "discarded"
              ? { ...base, verb: "discarded" }
              : { ...base, verb: "changed" };
      ctx.emit({ type: "action", action });
      return toolOk(`Guardado ${next.value.id} atualizado (${next.value.status}).`);
    });
  },
});
