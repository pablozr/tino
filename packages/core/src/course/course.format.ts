import type { Result } from "../shared/result.types.ts";
import { joinFrontmatter, splitFrontmatter } from "../shared/frontmatter.rules.ts";
import { issueFromZod } from "../shared/zod.rules.ts";
import { courseFrontmatterSchema } from "./course.schema.ts";
import { courseIdSchema } from "../shared/id.schema.ts";
import type { Course } from "./course.types.ts";

export function parseCourseMarkdown(id: string, md: string): Result<Course> {
  const idCheck = courseIdSchema.safeParse(id);
  if (!idCheck.success) return { ok: false, error: issueFromZod(idCheck.error, "id") };

  const split = splitFrontmatter(md);
  if (!split.ok) return split;
  const meta = courseFrontmatterSchema.safeParse(split.value.data);
  if (!meta.success) return { ok: false, error: issueFromZod(meta.error) };

  const ids = new Set<string>();
  for (const item of meta.data.outline) {
    if (ids.has(item.id)) {
      return { ok: false, error: { path: "outline", message: `Campo "outline": a aula "${item.id}" aparece mais de uma vez.` } };
    }
    ids.add(item.id);
  }
  return { ok: true, value: { ...meta.data, id, description: split.value.body.trim() } };
}

export function formatCourseMarkdown(c: Course): string {
  const { id: _id, description, ...frontmatter } = c;
  return joinFrontmatter(frontmatter, description === "" ? "" : `\n${description}\n`);
}
