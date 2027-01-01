import type { Result } from "../shared/result.types.ts";
import { joinFrontmatter, splitFrontmatter } from "../shared/frontmatter.rules.ts";
import { splitH2Sections } from "../shared/markdown-sections.rules.ts";
import { issueFromZod } from "../shared/zod.rules.ts";
import { lessonFrontmatterSchema, lessonIdSchema } from "./lesson.schema.ts";
import type { Lesson } from "./lesson.types.ts";

const EXPLANATION = "Explicação";
const EXAMPLE = "Exemplo";

const stepHeading = (stepId: string) => `Passo: ${stepId}`;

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

  const { steps, ...rest } = meta.data;
  const expected = [EXPLANATION, ...(steps ?? []).map((step) => stepHeading(step.id)), EXAMPLE];
  const inOrder = expected.map((name) => `"## ${name}"`).join(", ");

  const sections = splitH2Sections(split.value.body);
  const headings = sections.map((s) => s.heading);
  const unexpected = headings.find((h) => !expected.includes(h));
  if (unexpected !== undefined) return bodyError(`Seção "## ${unexpected}" não é aceita; use só ${inOrder}.`);
  const missing = expected.find((name) => !headings.includes(name));
  if (missing !== undefined) return bodyError(`Falta a seção "## ${missing}".`);
  if (headings.length !== expected.length || headings.some((h, i) => h !== expected[i])) {
    return bodyError(`As seções devem vir nesta ordem, cada uma uma só vez: ${inOrder}.`);
  }
  const empty = sections.find((s) => !s.content);
  if (empty) return bodyError(`A seção "## ${empty.heading}" está vazia.`);

  const contentOf = (name: string) => sections.find((s) => s.heading === name)?.content ?? "";
  return {
    ok: true,
    value: {
      ...rest,
      id,
      explanation: contentOf(EXPLANATION),
      example: contentOf(EXAMPLE),
      ...(steps ? { steps: steps.map((step) => ({ ...step, text: contentOf(stepHeading(step.id)) })) } : {}),
    },
  };
}

export function formatLessonMarkdown(lesson: Lesson): string {
  const { id: _id, explanation, example, steps, exercise, check, cards, ...head } = lesson;
  const frontmatter = {
    ...head,
    steps: steps?.map(({ text: _text, ...step }) => step),
    exercise,
    check,
    cards,
  };
  const sections = [
    `## ${EXPLANATION}\n\n${explanation}`,
    ...(steps ?? []).map((step) => `## ${stepHeading(step.id)}\n\n${step.text}`),
    `## ${EXAMPLE}\n\n${example}`,
  ];
  return joinFrontmatter(frontmatter, `${sections.join("\n\n")}\n`);
}
