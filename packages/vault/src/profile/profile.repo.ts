import { formatPlanMarkdown, formatProfileMarkdown, parsePlanMarkdown, parseProfileMarkdown } from "@tino/core";
import type { Plan, Profile, Result } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { createIssueBook } from "../fs/issue-book.ts";
import { readText } from "../fs/markdown-files.ts";
import { planFile, profileFile, relativeToRoot } from "../fs/paths.ts";

export function createProfileRepo(root: string, book: ReturnType<typeof createIssueBook>) {
  async function readMarkdown<T>(file: string, parse: (md: string) => Result<T>): Promise<T | null> {
    const rel = relativeToRoot(root, file);
    const text = await readText(file);
    if (text === null) return null;
    const parsed = parse(text);
    if (!parsed.ok) {
      book.set(rel, parsed.error.message);
      return null;
    }
    book.clear(rel);
    return parsed.value;
  }

  async function writeMarkdown(file: string, text: string): Promise<void> {
    await writeFileAtomic(file, text);
    book.clear(relativeToRoot(root, file));
  }

  return {
    readProfile: () => readMarkdown(profileFile(root), parseProfileMarkdown),
    writeProfile: (p: Profile) => writeMarkdown(profileFile(root), formatProfileMarkdown(p)),
    readPlan: () => readMarkdown(planFile(root), parsePlanMarkdown),
    writePlan: (p: Plan) => writeMarkdown(planFile(root), formatPlanMarkdown(p)),
  };
}
