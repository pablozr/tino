import type { Result } from "../shared/result.types.ts";
import { joinFrontmatter, splitFrontmatter } from "../shared/frontmatter.rules.ts";
import { splitH2Sections } from "../shared/markdown-sections.rules.ts";
import { issueFromZod } from "../shared/zod.rules.ts";
import { lessonFrontmatterSchema, lessonIdSchema } from "./lesson.schema.ts";
import type { Lesson } from "./lesson.types.ts";

const EXPLANATION = "Explicação";
const EXAMPLE = "Exemplo";

function bodyError(message: string): Result<Lesson> {
  return { ok: false, error: { path: "corpo", message } };
}

export function parseLessonMarkdown(id: string, md: string): Result<Lesson> {
  const idCheck = lessonIdSchema.safeParse(id);
  if (!idCheck.success) return { ok: false, error: issueFromZod(idCheck.error, "id") };

  const split = splitFrontmatter(md);
  if (!split.ok) return split;
  const meta = lessonFrontmatterSchema.safeParse(split.value.data);
  if (!meta.success) return { ok: false, error: issueFromZod(meta.error) };

  const sections = splitH2Sections(split.value.body);
  const headings = sections.map((s) => s.heading);
  const unexpected = headings.find((h) => h !== EXPLANATION && h !== EXAMPLE);
  if (unexpected !== undefined) {
    return bodyError(`Seção "## ${unexpected}" não é aceita; use só "## ${EXPLANATION}" e "## ${EXAMPLE}".`);
  }
  for (const name of [EXPLANATION, EXAMPLE]) {
    if (!headings.includes(name)) return bodyError(`Falta a seção "## ${name}".`);
  }
  if (headings.length !== 2 || headings[0] !== EXPLANATION) {
    return bodyError(`As seções devem vir nesta ordem, cada uma uma só vez: "## ${EXPLANATION}" e depois "## ${EXAMPLE}".`);
  }
  const [explanation, example] = sections.map((s) => s.content);
  if (!explanation) return bodyError(`A seção "## ${EXPLANATION}" está vazia.`);
  if (!example) return bodyError(`A seção "## ${EXAMPLE}" está vazia.`);

  return { ok: true, value: { ...meta.data, id, explanation, example } };
}

export function formatLessonMarkdown(lesson: Lesson): string {
  const { id: _id, explanation, example, ...frontmatter } = lesson;
  return joinFrontmatter(frontmatter, `## ${EXPLANATION}\n\n${explanation}\n\n## ${EXAMPLE}\n\n${example}\n`);
}
