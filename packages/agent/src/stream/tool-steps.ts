import { courseIdSchema, lessonRefSchema, searchQuerySchema } from "@tino/core";
import type { Language, TutorEvent } from "@tino/core";
import { z } from "zod";
import { agentMessages } from "../messages.ts";
import { TOOL_PREFIX } from "../runtime/claude/agent-options.ts";

type ToolStep = Pick<Extract<TutorEvent, { type: "step_start" }>, "kind" | "label" | "detail">;

const courseInput = z.object({ courseId: courseIdSchema });
const searchInput = z.object({ text: searchQuerySchema.shape.text });
const webSearchInput = z.object({ query: z.string().min(1) });
const webFetchInput = z.object({ url: z.string().min(1) });

/** Rótulo e detalhe de uma chamada de ferramenta, como o aluno os vê na atividade do turno. */
export function describeToolStep(name: string, input: unknown, language: Language = "pt"): ToolStep {
  const t = agentMessages[language].steps;
  const lesson = lessonRefSchema.safeParse(input).data;
  const lessonPath = lesson ? `cursos/${lesson.courseId}/${lesson.lessonId}.md` : undefined;
  switch (name.startsWith(TOOL_PREFIX) ? name.slice(TOOL_PREFIX.length) : name) {
    case "read_study_state":
      return { kind: "read", label: t.readStudyState };
    case "read_lesson":
      return { kind: "read", label: t.readLesson, detail: lessonPath };
    case "search_vault":
      return { kind: "search", label: t.searchVault, detail: searchInput.safeParse(input).data?.text };
    case "author_lesson":
      return { kind: "write", label: t.authorLesson, detail: lessonPath };
    case "author_course": {
      const course = courseInput.safeParse(input).data;
      return { kind: "write", label: t.authorCourse, detail: course ? `cursos/${course.courseId}` : undefined };
    }
    case "discover_topics":
      return { kind: "web", label: t.discoverTopics };
    case "save_interest":
      return { kind: "write", label: t.saveInterest };
    case "update_saved":
      return { kind: "write", label: t.updateSaved };
    case "write_profile":
      return { kind: "write", label: t.writeProfile, detail: "perfil.md" };
    case "write_plan":
      return { kind: "write", label: t.writePlan, detail: "plano.md" };
    case "WebSearch":
      return { kind: "web", label: t.webSearch, detail: webSearchInput.safeParse(input).data?.query };
    case "WebFetch":
      return { kind: "web", label: t.webFetch, detail: webFetchInput.safeParse(input).data?.url };
    default:
      return { kind: "other", label: t.other };
  }
}
