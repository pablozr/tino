import { formatPlanMarkdown, formatProfileMarkdown, parsePlanMarkdown, parseProfileMarkdown } from "@tino/core";
import type { Plan, Profile, Result } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { readText } from "../fs/read-files.ts";
import { planFile, profileFile, relativeToRoot } from "../fs/paths.ts";
import { keepUnreadable } from "../fs/set-aside.ts";

export function createProfileRepo(root: string, book: IssueBook) {
  async function readMarkdown<T>(file: string, parse: (md: string) => Result<T>): Promise<T | null> {
    const rel = relativeToRoot(root, file);
    const text = await readText(root, file);
    if (text === null) {
      book.clear(rel);
      return null;
    }
    const parsed = parse(text);
    if (!parsed.ok) {
      book.set(rel, parsed.error.message);
      return null;
    }
    book.clear(rel);
    return parsed.value;
  }

  async function writeMarkdown(file: string, parse: (md: string) => Result<unknown>, text: string): Promise<void> {
    await keepUnreadable(root, file, parse);
    await writeFileAtomic(root, file, text);
    book.clear(relativeToRoot(root, file));
  }

  return {
    readProfile: () => readMarkdown(profileFile(root), parseProfileMarkdown),
    writeProfile: (p: Profile) => writeMarkdown(profileFile(root), parseProfileMarkdown, formatProfileMarkdown(p)),
    readPlan: () => readMarkdown(planFile(root), parsePlanMarkdown),
    writePlan: (p: Plan) => writeMarkdown(planFile(root), parsePlanMarkdown, formatPlanMarkdown(p)),
  };
}
