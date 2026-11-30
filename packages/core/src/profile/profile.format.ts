import type { Result } from "../shared/result.types.ts";
import { joinFrontmatter, splitFrontmatter } from "../shared/frontmatter.rules.ts";
import { issueFromZod } from "../shared/zod.rules.ts";
import { planFrontmatterSchema, profileFrontmatterSchema } from "./profile.schema.ts";
import type { Plan, Profile } from "./profile.types.ts";

function bodyOf(body: string): string {
  return body === "" ? "" : `\n${body}\n`;
}

export function parseProfileMarkdown(md: string): Result<Profile> {
  const split = splitFrontmatter(md);
  if (!split.ok) return split;
  const meta = profileFrontmatterSchema.safeParse(split.value.data);
  if (!meta.success) return { ok: false, error: issueFromZod(meta.error) };
  return { ok: true, value: { ...meta.data, body: split.value.body.trim() } };
}

export function formatProfileMarkdown(p: Profile): string {
  const { body, ...frontmatter } = p;
  return joinFrontmatter(frontmatter, bodyOf(body));
}

export function parsePlanMarkdown(md: string): Result<Plan> {
  const split = splitFrontmatter(md);
  if (!split.ok) return split;
  const meta = planFrontmatterSchema.safeParse(split.value.data);
  if (!meta.success) return { ok: false, error: issueFromZod(meta.error) };
  return { ok: true, value: { ...meta.data, body: split.value.body.trim() } };
}

export function formatPlanMarkdown(p: Plan): string {
  const { body, ...frontmatter } = p;
  return joinFrontmatter(frontmatter, bodyOf(body));
}
