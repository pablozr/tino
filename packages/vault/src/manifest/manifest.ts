import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { basename } from "node:path";
import { courseIdSchema, isoDateSchema, lessonIdSchema } from "@tino/core";
import type { VaultDocumentKind, VaultManifestEntry } from "@tino/core";
import { listEntries } from "../fs/read-files.ts";
import { courseDir, courseFile, coursesDir, lessonFile, planFile, profileFile, progressFile, relativeToRoot, sessionFile, sessionsDir, todayFile } from "../fs/paths.ts";

type Where = { courseId?: string; lessonId?: string; date?: string };

export function createManifestReader(root: string) {
  // Arquivo que sumiu entre a listagem e a leitura (ENOENT) simplesmente fica de fora.
  async function entry(file: string, kind: VaultDocumentKind, where: Where = {}): Promise<VaultManifestEntry | null> {
    try {
      const [info, bytes] = await Promise.all([stat(file), readFile(file)]);
      return {
        path: relativeToRoot(root, file),
        kind,
        courseId: where.courseId ?? null,
        lessonId: where.lessonId ?? null,
        date: where.date ?? null,
        mtimeMs: info.mtimeMs,
        size: info.size,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async function sessionEntries(): Promise<(VaultManifestEntry | null)[]> {
    const names = (await listEntries(sessionsDir(root))).filter((e) => e.isFile() && e.name.endsWith(".json")).map((e) => basename(e.name, ".json"));
    return Promise.all(names.filter((date) => isoDateSchema.safeParse(date).success).map((date) => entry(sessionFile(root, date), "session", { date })));
  }

  async function courseEntries(courseId: string): Promise<(VaultManifestEntry | null)[]> {
    const names = (await listEntries(courseDir(root, courseId))).filter((e) => e.isFile() && e.name.endsWith(".md")).map((e) => basename(e.name, ".md"));
    const lessons = names.filter((lessonId) => lessonIdSchema.safeParse(lessonId).success);
    return Promise.all([
      entry(courseFile(root, courseId), "course", { courseId }),
      ...lessons.map((lessonId) => entry(lessonFile(root, courseId, lessonId), "lesson", { courseId, lessonId })),
    ]);
  }

  async function manifest(): Promise<VaultManifestEntry[]> {
    const courseIds = (await listEntries(coursesDir(root)))
      .filter((e) => e.isDirectory() && courseIdSchema.safeParse(e.name).success)
      .map((e) => e.name);
    const found = await Promise.all([
      entry(todayFile(root), "today"),
      entry(progressFile(root), "progress"),
      entry(profileFile(root), "profile"),
      entry(planFile(root), "plan"),
      sessionEntries(),
      ...courseIds.map(courseEntries),
    ]);
    return found
      .flat()
      .filter((e) => e !== null)
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  }

  return { manifest };
}
