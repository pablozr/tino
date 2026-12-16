import { mkdir, mkdtempDisposable, readdir, realpath, stat, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { codexPilotLoginCommand, codexPilotProfile, ensureCodexPilotHome } from "./codex-pilot.ts";

it("monta o comando PowerShell com o perfil entre aspas simples e escapa apóstrofo", () => {
  expect(codexPilotLoginCommand("C:\\Users\\João Silva\\AppData\\Local\\Tino\\codex-pilot"))
    .toBe("$env:CODEX_HOME = 'C:\\Users\\João Silva\\AppData\\Local\\Tino\\codex-pilot'; codex login");
  expect(codexPilotLoginCommand("C:\\Users\\D'Ávila\\codex-pilot"))
    .toBe("$env:CODEX_HOME = 'C:\\Users\\D''Ávila\\codex-pilot'; codex login");
});

it("coloca o perfil do piloto ao lado da preferência de motor", () => {
  const base = join("local", "Tino");
  expect(codexPilotProfile(join(base, "engine-preference.json"))).toBe(join(base, "codex-pilot"));
});

it("cria a pasta ausente fora do cofre e recusa caminho dentro do cofre", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-pilot-"));
  const vaultDir = join(fixture.path, "vault");
  await mkdir(vaultDir);
  const profile = join(fixture.path, "Preferências do João", "codex-pilot");
  await expect(stat(profile)).rejects.toMatchObject({ code: "ENOENT" });
  expect(await ensureCodexPilotHome(profile, vaultDir)).toBe(await realpath(profile));
  expect((await stat(profile)).isDirectory()).toBe(true);
  expect(await readdir(vaultDir)).toEqual([]);

  const inside = join(vaultDir, "codex-pilot");
  expect(await ensureCodexPilotHome(inside, vaultDir)).toBeNull();
  expect(await readdir(vaultDir)).toEqual([]);
});

it("recusa atalho que aponta para dentro do cofre", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-pilot-"));
  const vaultDir = join(fixture.path, "vault");
  const target = join(vaultDir, "codex-pilot");
  await mkdir(target, { recursive: true });
  const alias = join(fixture.path, "atalho");
  await symlink(vaultDir, alias, "junction");
  expect(await ensureCodexPilotHome(join(alias, "codex-pilot"), vaultDir)).toBeNull();

  const profileLink = join(fixture.path, "perfil-atalho");
  await symlink(target, profileLink, "junction");
  expect(await ensureCodexPilotHome(profileLink, vaultDir)).toBeNull();
  expect(await readdir(vaultDir)).toEqual(["codex-pilot"]);
});
