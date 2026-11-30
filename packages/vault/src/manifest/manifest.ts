import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { basename } from "node:path";
import { MTIME_SETTLE_MS, courseIdSchema, discoveryNameSchema, isoDateSchema, lessonIdSchema } from "@tino/core";
import type { KnownManifestEntry, VaultDocumentKind, VaultManifestEntry } from "@tino/core";
import { listEntries } from "../fs/read-files.ts";
import { assessmentFile, assessmentsDir, courseDir, courseFile, coursesDir, discoveriesDir, discoveryFile, lessonFile, planFile, profileFile, progressFile, relativeToRoot, reviewFile, sessionFile, sessionsDir, todayFile } from "../fs/paths.ts";

type Where = { courseId?: string; lessonId?: string; date?: string };

export function createManifestReader(root: string) {
  // Arquivo que sumiu entre a listagem e a leitura (ENOENT) simplesmente fica de fora.
  async function entry(file: string, kind: VaultDocumentKind, where: Where, known?: ReadonlyMap<string, KnownManifestEntry>): Promise<VaultManifestEntry | null> {
    try {
      const info = await stat(file);
      const path = relativeToRoot(root, file);
      const previous = known?.get(path);
      const unchanged =
        previous !== undefined &&
        previous.size === info.size &&
        previous.mtimeMs === info.mtimeMs &&
        info.mtimeMs <= Date.now() &&
        info.mtimeMs < previous.hashedAtMs - MTIME_SETTLE_MS;
      const sha256 = unchanged ? previous.sha256 : createHash("sha256").update(await readFile(file)).digest("hex");
      return {
        path,
        kind,
        courseId: where.courseId ?? null,
        lessonId: where.lessonId ?? null,
        date: where.date ?? null,
        mtimeMs: info.mtimeMs,
        size: info.size,
        sha256,
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async function sessionEntries(known?: ReadonlyMap<string, KnownManifestEntry>): Promise<(VaultManifestEntry | null)[]> {
    const names = (await listEntries(sessionsDir(root))).filter((e) => e.isFile() && e.name.endsWith(".json")).map((e) => basename(e.name, ".json"));
    return Promise.all(names.filter((date) => isoDateSchema.safeParse(date).success).map((date) => entry(sessionFile(root, date), "session", { date }, known)));
  }

  async function assessmentEntries(known?: ReadonlyMap<string, KnownManifestEntry>): Promise<(VaultManifestEntry | null)[]> {
    const names = (await listEntries(assessmentsDir(root))).filter((e) => e.isFile() && e.name.endsWith(".json")).map((e) => basename(e.name, ".json"));
    return Promise.all(names.filter((date) => isoDateSchema.safeParse(date).success).map((date) => entry(assessmentFile(root, date), "assessment", { date }, known)));
  }

  async function discoveryEntries(known?: ReadonlyMap<string, KnownManifestEntry>): Promise<(VaultManifestEntry | null)[]> {
    const names = (await listEntries(discoveriesDir(root))).filter((e) => e.isFile() && e.name.endsWith(".md")).map((e) => basename(e.name, ".md"));
    return Promise.all(
      names
        .filter((name) => discoveryNameSchema.safeParse(name).success)
        .map((name) => entry(discoveryFile(root, name), "discovery", { date: name.slice(0, 10) }, known)),
    );
  }

  async function courseEntries(courseId: string, known?: ReadonlyMap<string, KnownManifestEntry>): Promise<(VaultManifestEntry | null)[]> {
    const names = (await listEntries(courseDir(root, courseId))).filter((e) => e.isFile() && e.name.endsWith(".md")).map((e) => basename(e.name, ".md"));
    const lessons = names.filter((lessonId) => lessonIdSchema.safeParse(lessonId).success);
    return Promise.all([
      entry(courseFile(root, courseId), "course", { courseId }, known),
      ...lessons.map((lessonId) => entry(lessonFile(root, courseId, lessonId), "lesson", { courseId, lessonId }, known)),
    ]);
  }

  async function manifest(known?: ReadonlyMap<string, KnownManifestEntry>): Promise<VaultManifestEntry[]> {
    const courseIds = (await listEntries(coursesDir(root)))
      .filter((e) => e.isDirectory() && courseIdSchema.safeParse(e.name).success)
      .map((e) => e.name);
    const found = await Promise.all([
      entry(todayFile(root), "today", {}, known),
      entry(progressFile(root), "progress", {}, known),
      entry(profileFile(root), "profile", {}, known),
      entry(planFile(root), "plan", {}, known),
      entry(reviewFile(root), "review", {}, known),
      assessmentEntries(known),
      sessionEntries(known),
      discoveryEntries(known),
      ...courseIds.map((courseId) => courseEntries(courseId, known)),
    ]);
    return found
      .flat()
      .filter((e) => e !== null)
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  }

  return { manifest };
}
