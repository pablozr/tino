import { mkdir, mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { createLanguagePreference } from "./language-preference.ts";

async function fixture(enabled = true) {
  const directory = await mkdtempDisposable(join(tmpdir(), "tino-language-"));
  const file = join(directory.path, "local", "language.json");
  const vaultDir = join(directory.path, "vault");
  return { file, vaultDir, preference: createLanguagePreference({ file, vaultDir, enabled }), [Symbol.asyncDispose]: () => directory[Symbol.asyncDispose]() };
}

it.each([["pt-BR", "pt"], ["pt-PT", "pt"], ["pt", "pt"], ["en-US", "en"], ["es-ES", "en"]])(
  "instalação nova com o Windows em %s começa em %s",
  async (locale, language) => {
    await using test = await fixture();
    await test.preference.chooseInitial(locale);
    expect(await test.preference.current()).toBe(language);
  },
);

it("quem já tem estudos continua em português, e uma pasta vazia conta como instalação nova", async () => {
  await using old = await fixture();
  await mkdir(old.vaultDir);
  await writeFile(join(old.vaultDir, "perfil.md"), "x");
  await old.preference.chooseInitial("en-US");
  expect(await old.preference.current()).toBe("pt");

  await using empty = await fixture();
  await mkdir(empty.vaultDir);
  await empty.preference.chooseInitial("en-US");
  expect(await empty.preference.current()).toBe("en");
});

it("a primeira escolha e a da pessoa não mudam nas aberturas seguintes", async () => {
  await using test = await fixture();
  await test.preference.chooseInitial("en-US");
  await mkdir(test.vaultDir);
  await writeFile(join(test.vaultDir, "perfil.md"), "x");
  await test.preference.chooseInitial("pt-BR");
  expect(await test.preference.current()).toBe("en");

  await test.preference.save("pt");
  await test.preference.chooseInitial("en-US");
  expect(JSON.parse(await readFile(test.file, "utf8"))).toEqual({ language: "pt" });
});

it("desligada, responde português e não grava nada", async () => {
  await using test = await fixture(false);
  await test.preference.chooseInitial("en-US");
  expect(await test.preference.current()).toBe("pt");
  await expect(readFile(test.file)).rejects.toMatchObject({ code: "ENOENT" });
});

it("um arquivo inválido vale português até a próxima escolha", async () => {
  await using test = await fixture();
  await test.preference.save("en");
  await writeFile(test.file, "{");
  expect(await test.preference.current()).toBe("pt");
});

it("recusa gravar dentro do cofre", async () => {
  await using test = await fixture();
  const inside = createLanguagePreference({ file: join(test.vaultDir, "language.json"), vaultDir: test.vaultDir, enabled: true });
  await expect(inside.save("en")).rejects.toThrow("fora do cofre");
});
