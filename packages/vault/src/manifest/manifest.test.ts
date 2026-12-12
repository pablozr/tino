import { createHash } from "node:crypto";
import { mkdir, readFile, stat, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { KnownManifestEntry } from "@tino/core";
import { describe, expect } from "vitest";
import { createFileVault } from "../create-file-vault.ts";
import { createManifestReader } from "./manifest.ts";
import { vaultTest, sampleCourse, sampleLesson, sampleSession } from "../testing/vault.test-data.ts";

describe("manifest", () => {
  vaultTest("lista os 7 tipos de arquivo, ordenados por caminho, com hash do conteúdo", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await vault.writeToday(sampleSession("2026-11-30"));
    await vault.writeProgress({ version: 1, lessons: {} });
    await vault.writeProfile({ updatedAt: "2026-11-30", body: "Perfil." });
    await vault.writePlan({ dailyMinutes: 25, body: "Plano." });
    await vault.writeCourse(sampleCourse());
    await vault.writeLesson("sistemas-distribuidos", sampleLesson());
    await mkdir(join(root, "sessoes"));
    await writeFile(join(root, "sessoes", "2026-11-29.json"), JSON.stringify(sampleSession("2026-11-29")));

    const entries = await vault.manifest();
    expect(entries.map((e) => [e.path, e.kind])).toEqual([
      ["cursos/sistemas-distribuidos/03-filas.md", "lesson"],
      ["cursos/sistemas-distribuidos/COURSE.md", "course"],
      ["hoje.json", "today"],
      ["perfil.md", "profile"],
      ["plano.md", "plan"],
      ["progresso.json", "progress"],
      ["sessoes/2026-11-29.json", "session"],
    ]);
    const lesson = entries[0]!;
    expect(lesson).toMatchObject({ courseId: "sistemas-distribuidos", lessonId: "03-filas", date: null });
    expect(entries[6]).toMatchObject({ courseId: null, lessonId: null, date: "2026-11-29" });
    const profile = entries[3]!;
    expect(profile.sha256).toBe(createHash("sha256").update(await readFile(join(root, "perfil.md"))).digest("hex"));
    expect(profile.size).toBeGreaterThan(0);
  });

  vaultTest("lista avaliações por dia e o estado da revisão", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await vault.writeReviewState({ version: 1, cards: {} });
    await mkdir(join(root, "avaliacoes"));
    await writeFile(join(root, "avaliacoes", "2026-11-30.json"), JSON.stringify({ version: 1, date: "2026-11-30", assessments: [] }));
    await writeFile(join(root, "avaliacoes", "ontem.json"), "{}");

    const entries = await vault.manifest();
    expect(entries.map((e) => [e.path, e.kind, e.date])).toEqual([
      ["avaliacoes/2026-11-30.json", "assessment", "2026-11-30"],
      ["revisao.json", "review", null],
    ]);
  });

  vaultTest("muda o hash quando o conteúdo muda", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await vault.writeProfile({ updatedAt: "2026-11-30", body: "A" });
    const before = (await vault.manifest())[0]!;
    await vault.writeProfile({ updatedAt: "2026-11-30", body: "B" });
    const after = (await vault.manifest())[0]!;
    expect(after.path).toBe(before.path);
    expect(after.sha256).not.toBe(before.sha256);
  });

  vaultTest("ignora temporários, arquivos inválidos e nomes que não são ids", async (roots) => {
    const root = await roots.make();
    await mkdir(join(root, "sessoes"));
    await mkdir(join(root, "cursos", "Curso Ruim"), { recursive: true });
    await mkdir(join(root, "cursos", "ok"), { recursive: true });
    await writeFile(join(root, "hoje.json"), "{}");
    await writeFile(join(root, "hoje.invalid-1.json"), "{}");
    await writeFile(join(root, ".tmp-x"), "x");
    await writeFile(join(root, "sessoes", ".tmp-2026-11-29.json"), "{}");
    await writeFile(join(root, "sessoes", "ontem.json"), "{}");
    await writeFile(join(root, "cursos", "Curso Ruim", "COURSE.md"), "x");
    await writeFile(join(root, "cursos", "ok", ".tmp-01-a.md"), "x");
    await writeFile(join(root, "cursos", "ok", "notas.md"), "x");

    expect((await createManifestReader(root).manifest()).map((e) => e.path)).toEqual(["hoje.json"]);
  });

  vaultTest("devolve lista vazia para uma pasta vazia", async (roots) => {
    const root = await roots.make();
    expect(await createManifestReader(root).manifest()).toEqual([]);
  });

  describe("com entradas conhecidas", () => {
    const realSha = (text: string) => createHash("sha256").update(text).digest("hex");

    // Arquivo com mtime de 1 hora atrás; `known` aponta um sha falso para provar se houve leitura.
    async function setup(makeRoot: () => Promise<string>, overrides: (info: { mtimeMs: number; size: number }) => Partial<KnownManifestEntry>) {
      const root = await makeRoot();
      await writeFile(join(root, "perfil.md"), "conteudo");
      const old = new Date(Date.now() - 3_600_000);
      await utimes(join(root, "perfil.md"), old, old);
      const info = await stat(join(root, "perfil.md"));
      const known = new Map([["perfil.md", { sha256: "falso", mtimeMs: info.mtimeMs, size: info.size, hashedAtMs: Date.now(), ...overrides(info) }]]);
      return { root, known };
    }

    vaultTest("reusa o hash quando tamanho e mtime não mudaram e o arquivo estava quieto", async (roots) => {
      const { root, known } = await setup(roots.make, () => ({}));
      expect((await createManifestReader(root).manifest(known))[0]!.sha256).toBe("falso");
    });

    vaultTest("recalcula quando o arquivo foi hasheado dentro da janela de 2 s do mtime", async (roots) => {
      const { root, known } = await setup(roots.make, (info) => ({ hashedAtMs: info.mtimeMs + 1000 }));
      expect((await createManifestReader(root).manifest(known))[0]!.sha256).toBe(realSha("conteudo"));
    });

    vaultTest("recalcula quando o tamanho é diferente", async (roots) => {
      const { root, known } = await setup(roots.make, (info) => ({ size: info.size + 1 }));
      expect((await createManifestReader(root).manifest(known))[0]!.sha256).toBe(realSha("conteudo"));
    });

    vaultTest("recalcula quando o mtime mudou", async (roots) => {
      const { root, known } = await setup(roots.make, (info) => ({ mtimeMs: info.mtimeMs - 5000 }));
      expect((await createManifestReader(root).manifest(known))[0]!.sha256).toBe(realSha("conteudo"));
    });

    vaultTest("recalcula quando o mtime está no futuro", async (roots) => {
      const root = await roots.make();
      await writeFile(join(root, "perfil.md"), "conteudo");
      const future = new Date(Date.now() + 3_600_000);
      await utimes(join(root, "perfil.md"), future, future);
      const info = await stat(join(root, "perfil.md"));
      const known = new Map([["perfil.md", { sha256: "falso", mtimeMs: info.mtimeMs, size: info.size, hashedAtMs: info.mtimeMs + 10_000 }]]);
      expect((await createManifestReader(root).manifest(known))[0]!.sha256).toBe(realSha("conteudo"));
    });
  });
});
