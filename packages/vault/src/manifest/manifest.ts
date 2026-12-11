import { createHash } from "node:crypto";
import { basename } from "node:path";
import { MTIME_SETTLE_MS, courseIdSchema, discoveryNameSchema, isoDateSchema, lessonIdSchema } from "@tino/core";
import type { KnownManifestEntry, VaultDocumentKind, VaultManifestEntry } from "@tino/core";
import { listEntries, readBytes } from "../fs/read-files.ts";
import { assessmentFile, assessmentsDir, courseDir, courseFile, coursesDir, discoveriesDir, discoveryFile, lessonFile, planFile, profileFile, progressFile, relativeToRoot, reviewFile, sessionFile, sessionsDir, todayFile } from "../fs/paths.ts";
import { skipBlockedPath, vaultPathInfo } from "../fs/vault-path.ts";

type Where = { courseId?: string; lessonId?: string; date?: string };

export function createManifestReader(root: string, log: (message: string) => void = console.warn) {
  // Arquivo que sumiu entre a listagem e a leitura (ENOENT) simplesmente fica de fora.
  async function readEntry(file: string, kind: VaultDocumentKind, where: Where, known?: ReadonlyMap<string, KnownManifestEntry>): Promise<VaultManifestEntry | null> {
    const info = vaultPathInfo(root, file, "file");
    if (!info) return null;
    const path = relativeToRoot(root, file);
    const previous = known?.get(path);
    const unchanged =
      previous !== undefined &&
      previous.size === info.size &&
      previous.mtimeMs === info.mtimeMs &&
      info.mtimeMs <= Date.now() &&
      info.mtimeMs < previous.hashedAtMs - MTIME_SETTLE_MS;
    let sha256 = previous?.sha256;
    if (!unchanged || sha256 === undefined) {
      const contents = await readBytes(root, file);
      if (contents === null) return null;
      sha256 = createHash("sha256").update(contents).digest("hex");
    }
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
  }

  function entry(file: string, kind: VaultDocumentKind, where: Where, known?: ReadonlyMap<string, KnownManifestEntry>) {
    return skipBlockedPath(() => readEntry(file, kind, where, known), log);
  }

  async function sessionEntries(known?: ReadonlyMap<string, KnownManifestEntry>): Promise<(VaultManifestEntry | null)[]> {
    const names = (await listEntries(root, sessionsDir(root), log)).filter((e) => (e.isFile() || e.isSymbolicLink()) && e.name.endsWith(".json")).map((e) => basename(e.name, ".json"));
    return Promise.all(names.filter((date) => isoDateSchema.safeParse(date).success).map((date) => entry(sessionFile(root, date), "session", { date }, known)));
  }

  async function assessmentEntries(known?: ReadonlyMap<string, KnownManifestEntry>): Promise<(VaultManifestEntry | null)[]> {
    const names = (await listEntries(root, assessmentsDir(root), log)).filter((e) => (e.isFile() || e.isSymbolicLink()) && e.name.endsWith(".json")).map((e) => basename(e.name, ".json"));
    return Promise.all(names.filter((date) => isoDateSchema.safeParse(date).success).map((date) => entry(assessmentFile(root, date), "assessment", { date }, known)));
  }

  async function discoveryEntries(known?: ReadonlyMap<string, KnownManifestEntry>): Promise<(VaultManifestEntry | null)[]> {
    const names = (await listEntries(root, discoveriesDir(root), log)).filter((e) => (e.isFile() || e.isSymbolicLink()) && e.name.endsWith(".md")).map((e) => basename(e.name, ".md"));
    return Promise.all(
      names
        .filter((name) => discoveryNameSchema.safeParse(name).success)
        .map((name) => entry(discoveryFile(root, name), "discovery", { date: name.slice(0, 10) }, known)),
    );
  }

  async function courseEntries(courseId: string, known?: ReadonlyMap<string, KnownManifestEntry>): Promise<(VaultManifestEntry | null)[]> {
    const names = (await listEntries(root, courseDir(root, courseId), log)).filter((e) => (e.isFile() || e.isSymbolicLink()) && e.name.endsWith(".md")).map((e) => basename(e.name, ".md"));
    const lessons = names.filter((lessonId) => lessonIdSchema.safeParse(lessonId).success);
    return Promise.all([
      entry(courseFile(root, courseId), "course", { courseId }, known),
      ...lessons.map((lessonId) => entry(lessonFile(root, courseId, lessonId), "lesson", { courseId, lessonId }, known)),
    ]);
  }

  async function manifest(known?: ReadonlyMap<string, KnownManifestEntry>): Promise<VaultManifestEntry[]> {
    const courseIds = (await listEntries(root, coursesDir(root), log))
      .filter((e) => (e.isDirectory() || e.isSymbolicLink()) && courseIdSchema.safeParse(e.name).success)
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
