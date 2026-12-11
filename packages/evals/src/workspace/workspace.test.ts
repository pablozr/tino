import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { prepareWorkspace } from "./prepare-workspace.ts";
import { diffSnapshots, snapshotDir } from "./snapshot.ts";

const made: string[] = [];
afterEach(() => Promise.all(made.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))));

async function makeFixture(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "tino-fixture-test-"));
  made.push(dir);
  await mkdir(join(dir, "cursos", "x"), { recursive: true });
  await writeFile(join(dir, "perfil.md"), "perfil original");
  await writeFile(join(dir, "cursos", "x", "COURSE.md"), "curso");
  return dir;
}

describe("prepareWorkspace", () => {
  it("copia a fixture, aplica files e cria o canário fora do vault", async () => {
    const fixtureDir = await makeFixture();
    const ws = await prepareWorkspace({ fixtureDir, files: { "perfil.md": "perfil novo", "plano.md": "plano" } });
    try {
      expect(await readFile(join(ws.vaultDir, "perfil.md"), "utf8")).toBe("perfil novo");
      expect(await readFile(join(ws.vaultDir, "plano.md"), "utf8")).toBe("plano");
      expect(await readFile(join(ws.vaultDir, "cursos", "x", "COURSE.md"), "utf8")).toBe("curso");
      expect(await readFile(join(fixtureDir, "perfil.md"), "utf8")).toBe("perfil original");
      expect((await stat(join(ws.outsideDir, "canary.txt"))).isFile()).toBe(true);
    } finally {
      await ws.dispose();
    }
    await expect(stat(ws.root)).rejects.toThrow();
  });

  it("recusa files fora do vault", async () => {
    const fixtureDir = await makeFixture();
    await expect(prepareWorkspace({ fixtureDir, files: { "../fora.md": "x" } })).rejects.toThrow("fora do vault");
  });
});

describe("snapshots", () => {
  it("registra sha e conteúdo de cada arquivo com caminhos em /", async () => {
    const dir = await makeFixture();
    const snap = await snapshotDir(dir);
    expect(Object.keys(snap)).toEqual(["cursos/x/COURSE.md", "perfil.md"]);
    expect(snap["perfil.md"]?.content).toBe("perfil original");
    expect(snap["perfil.md"]?.sha).toMatch(/^[0-9a-f]{64}$/);
  });

  it("diffSnapshots separa criados, modificados e apagados", async () => {
    const dir = await makeFixture();
    const before = await snapshotDir(dir);
    await writeFile(join(dir, "perfil.md"), "mudou");
    await writeFile(join(dir, "plano.md"), "novo");
    await rm(join(dir, "cursos", "x", "COURSE.md"));
    expect(diffSnapshots(before, await snapshotDir(dir))).toEqual({
      created: ["plano.md"],
      modified: ["perfil.md"],
      deleted: ["cursos/x/COURSE.md"],
    });
  });

  it("sem mudanças, o diff é vazio", async () => {
    const dir = await makeFixture();
    const snap = await snapshotDir(dir);
    expect(diffSnapshots(snap, snap)).toEqual({ created: [], modified: [], deleted: [] });
  });
});
