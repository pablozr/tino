import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, vi } from "vitest";
import { createFileVault } from "../create-file-vault.ts";
import { vaultTest, sampleSession } from "../testing/vault.test-data.ts";

const { copyFail } = vi.hoisted(() => ({ copyFail: { code: "" } }));

vi.mock("node:fs/promises", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...fs,
    copyFile: async (from: string, to: string, mode?: number) => {
      if (copyFail.code !== "") throw Object.assign(new Error(copyFail.code), { code: copyFail.code });
      return fs.copyFile(from, to, mode);
    },
  };
});

const BOM = "\uFEFF";
const profile = { updatedAt: "2026-11-30", repos: [], body: "Perfil novo." };
const copiesIn = async (dir: string) => (await readdir(dir)).filter((n) => n.includes(".invalid-"));

describe("JSON com BOM e em quarentena", () => {
  vaultTest("lê JSON salvo com BOM sem guardar cópia", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await writeFile(join(root, "progresso.json"), `${BOM}{"version":1,"lessons":{"a/01-b":{"completedAt":"2026-11-30T10:00:00.000Z"}}}`);
    expect(Object.keys((await vault.readProgress()).lessons)).toEqual(["a/01-b"]);
    expect(await readdir(root)).toEqual(["progresso.json"]);
    expect(vault.issues()).toEqual([]);
  });

  vaultTest("o aviso continua depois de gravar e de reiniciar, até o arquivo guardado sair", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await vault.writeToday(sampleSession());
    for (const name of ["revisao.json", "progresso.json", "estudos.json", "hoje.json"]) await writeFile(join(root, name), "{ quebrado");
    const day = "2026-11-30.json";
    await mkdir(join(root, "avaliacoes"));
    await writeFile(join(root, "avaliacoes", day), "nada");

    const review = await vault.readReviewState();
    const progress = await vault.readProgress();
    await vault.readStudies();
    await vault.readToday();
    await vault.listAssessments();
    await vault.writeReviewState(review);
    await vault.writeProgress(progress);

    const paths = [`avaliacoes/${day}`, "estudos.json", "hoje.json", "progresso.json", "revisao.json"];
    const issues = createFileVault({ root }).issues();
    expect(issues.map((i) => i.path).sort()).toEqual(paths);
    const kept = (await readdir(root)).find((n) => n.startsWith("revisao.invalid-")) ?? "";
    const message = issues.find((i) => i.path === "revisao.json")?.message ?? "";
    expect(message).toContain(kept);
    expect(message).toContain("recomeçou");
    expect(message).toContain("Apagar ou mover");

    for (const dir of [root, join(root, "avaliacoes")]) {
      for (const name of await readdir(dir)) if (name.includes(".invalid-")) await rm(join(dir, name));
    }
    expect(createFileVault({ root }).issues()).toEqual([]);
  });
});

describe("cópia ao lado sob ataque", () => {
  vaultTest("muitas cópias no mesmo milissegundo não se sobrescrevem", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      for (let i = 0; i < 12; i++) {
        await writeFile(join(root, "perfil.md"), `versão ${i}\n`);
        await vault.writeProfile(profile);
      }
    } finally {
      vi.useRealTimers();
    }
    const names = await copiesIn(root);
    const texts = await Promise.all(names.map((n) => readFile(join(root, n), "utf8")));
    expect(texts.sort()).toEqual(Array.from({ length: 12 }, (_, i) => `versão ${i}\n`).sort());
    for (const name of names) expect(vault.issues()[0]?.message).toContain(name);
  });

  vaultTest("tentativas repetidas reaproveitam a cópia com os mesmos bytes", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await writeFile(join(root, "plano.md"), "à mão\n");
    await vault.writeProfile(profile);
    // O mesmo texto volta ao arquivo, como numa gravação que falhou depois da cópia.
    for (const text of ["à mão\n", "à mão\n", "outra\n", "à mão\n"]) {
      await writeFile(join(root, "perfil.md"), text);
      await vault.writeProfile(profile);
    }
    const names = await copiesIn(root);
    const texts = await Promise.all(names.map((n) => readFile(join(root, n), "utf8")));
    expect(texts.sort()).toEqual(["outra\n", "à mão\n"]);
  });

  vaultTest("cópia que falha deixa o original intacto", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await writeFile(join(root, "perfil.md"), "à mão\n");
    for (const code of ["EPERM", "EBUSY", "ENOSPC"]) {
      copyFail.code = code;
      try {
        await expect(vault.writeProfile(profile)).rejects.toThrow(code);
      } finally {
        copyFail.code = "";
      }
      expect(await readFile(join(root, "perfil.md"), "utf8")).toBe("à mão\n");
    }
  });

  vaultTest("BOM com JSON inválido e arquivo vazio são guardados byte a byte", async (roots) => {
    for (const text of [`${BOM}{ ruim`, "", BOM]) {
      const root = await roots.make();
      await writeFile(join(root, "progresso.json"), text);
      await createFileVault({ root }).readProgress();
      const [copy] = await copiesIn(root);
      expect(await readFile(join(root, copy ?? ""), "utf8")).toBe(text);
    }
  });

  vaultTest("perfil em UTF-16 é copiado byte a byte; com BOM e CRLF é lido sem cópia", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    const utf16 = Buffer.from(`${BOM}anotação`, "utf16le");
    await writeFile(join(root, "perfil.md"), utf16);
    await vault.writeProfile(profile);
    const [copy] = await copiesIn(root);
    expect(await readFile(join(root, copy ?? ""))).toEqual(utf16);
    await rm(join(root, copy ?? ""));

    await writeFile(join(root, "perfil.md"), `${BOM}---\r\nupdatedAt: 2026-11-30\r\nrepos: []\r\n---\r\ncorpo\r\n`);
    expect(await vault.readProfile()).not.toBeNull();
    await vault.writeProfile(profile);
    expect(await copiesIn(root)).toEqual([]);
  });

  vaultTest("apagar a cópia de um JSON em quarentena dispensa o aviso sem reiniciar", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await writeFile(join(root, "progresso.json"), "{");
    await vault.readProgress();
    const [copy] = await copiesIn(root);
    await rm(join(root, copy ?? ""));
    await vault.readProgress();
    expect(vault.issues()).toEqual([]);
  });
});
