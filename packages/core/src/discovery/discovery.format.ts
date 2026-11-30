import type { Result } from "../shared/result.types.ts";
import { joinFrontmatter, splitFrontmatter } from "../shared/frontmatter.rules.ts";
import { issueFromZod } from "../shared/zod.rules.ts";
import { discoveryFrontmatterSchema } from "./discovery.schema.ts";
import type { DiscoveryEntry } from "./discovery.types.ts";

export function discoveryBody(entry: DiscoveryEntry): string {
  const lines = [`# ${entry.topic}`];
  entry.proposals.forEach((p, i) => {
    lines.push("", `## ${i + 1}. ${p.title}`, "", p.why, "", "O que você vai aprender:");
    for (const item of p.whatYouWillLearn) lines.push(`- ${item}`);
    lines.push("", `Nível: ${p.level}`, "", "Fontes:");
    for (const s of p.sources) lines.push(`- [${s.title}](${s.url}) (${s.kind}): ${s.note}`);
  });
  return lines.join("\n");
}

export function formatDiscoveryMarkdown(entry: DiscoveryEntry): string {
  return joinFrontmatter(entry, `\n${discoveryBody(entry)}\n`);
}

export function parseDiscoveryMarkdown(md: string): Result<DiscoveryEntry> {
  const split = splitFrontmatter(md);
  if (!split.ok) return split;
  const meta = discoveryFrontmatterSchema.safeParse(split.value.data);
  if (!meta.success) return { ok: false, error: issueFromZod(meta.error) };
  return { ok: true, value: meta.data };
}
