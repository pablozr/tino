import { courseIdSchema, lessonRefSchema, searchQuerySchema } from "@tino/core";
import type { TutorEvent } from "@tino/core";
import { z } from "zod";
import { TOOL_PREFIX } from "../runtime/claude/agent-options.ts";

type ToolStep = Pick<Extract<TutorEvent, { type: "step_start" }>, "kind" | "label" | "detail">;

const courseInput = z.object({ courseId: courseIdSchema });
const searchInput = z.object({ text: searchQuerySchema.shape.text });
const webSearchInput = z.object({ query: z.string().min(1) });
const webFetchInput = z.object({ url: z.string().min(1) });

const fixInput = z.object({ accepted: z.literal(true) });

/** Rótulo e detalhe de uma chamada de ferramenta, como o aluno os vê na atividade do turno. */
export function describeToolStep(name: string, input: unknown): ToolStep {
  const lesson = lessonRefSchema.safeParse(input).data;
  const lessonPath = lesson ? `cursos/${lesson.courseId}/${lesson.lessonId}.md` : undefined;
  switch (name.startsWith(TOOL_PREFIX) ? name.slice(TOOL_PREFIX.length) : name) {
    case "read_study_state":
      return { kind: "read", label: "Leu o estado do estudo" };
    case "read_lesson":
      return { kind: "read", label: "Leu a aula", detail: lessonPath };
    case "search_vault":
      return { kind: "search", label: "Buscou nas suas notas", detail: searchInput.safeParse(input).data?.text };
    case "author_lesson":
      return { kind: "write", label: "Escreveu a aula", detail: lessonPath };
    case "fix_lesson":
      // Sem o aceite a ferramenta só confere: dizer "Corrigiu" aqui seria falso.
      return fixInput.safeParse(input).success ? { kind: "write", label: "Corrigiu a aula", detail: lessonPath } : { kind: "read", label: "Conferiu a correção", detail: lessonPath };
    case "author_course": {
      const course = courseInput.safeParse(input).data;
      return { kind: "write", label: "Criou o curso", detail: course ? `cursos/${course.courseId}` : undefined };
    }
    case "discover_topics":
      return { kind: "web", label: "Pesquisou assuntos" };
    case "save_interest":
      return { kind: "write", label: "Guardou o interesse" };
    case "update_saved":
      return { kind: "write", label: "Atualizou um guardado" };
    case "write_profile":
      return { kind: "write", label: "Atualizou o perfil", detail: "perfil.md" };
    case "write_plan":
      return { kind: "write", label: "Atualizou o plano", detail: "plano.md" };
    case "WebSearch":
      return { kind: "web", label: "Pesquisou na web", detail: webSearchInput.safeParse(input).data?.query };
    case "WebFetch":
      return { kind: "web", label: "Abriu uma página", detail: webFetchInput.safeParse(input).data?.url };
    default:
      return { kind: "other", label: "Usou uma ferramenta" };
  }
}
