import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { DiscoveryEntry } from "@tino/core";
import { describe, expect } from "vitest";
import { createFileVault } from "../create-file-vault.ts";
import { vaultTest } from "../testing/vault.test-data.ts";

const source = (n: number) => ({ title: `Fonte ${n}`, url: `https://www.anthropic.com/engineering/f-${n}`, kind: "anchor" as const, note: "Explica." });
const proposal = (n: number) => ({
  title: `Proposta ${n}`,
  why: "Porque sim.",
  whatYouWillLearn: ["Um", "Dois", "Três"],
  level: "avançado" as const,
  sources: [source(1), source(2)],
});
const entry: DiscoveryEntry = {
  date: "2026-11-30",
  topic: "Avaliação de agentes",
  brief: "Quero avaliar agentes.",
  proposals: [proposal(1), proposal(2)],
};

describe("discovery.repo", () => {
  vaultTest("escreve e lê o mesmo objeto", async (roots) => {
    const vault = createFileVault({ root: await roots.make() });
    const path = await vault.writeDiscovery(entry);
    expect(path).toBe("descobertas/2026-11-30-avaliacao-de-agentes.md");
    expect(await vault.readDiscovery(path)).toEqual({ ok: true, value: entry });
  });

  vaultTest("dois registros do mesmo tópico no mesmo dia ganham sufixo", async (roots) => {
    const vault = createFileVault({ root: await roots.make() });
    await vault.writeDiscovery(entry);
    expect(await vault.writeDiscovery(entry)).toBe("descobertas/2026-11-30-avaliacao-de-agentes-2.md");
    expect(await vault.writeDiscovery(entry)).toBe("descobertas/2026-11-30-avaliacao-de-agentes-3.md");
  });

  vaultTest("o manifesto lista a descoberta com tipo e data", async (roots) => {
    const vault = createFileVault({ root: await roots.make() });
    await vault.writeDiscovery(entry);
    const found = await vault.manifest();
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ path: "descobertas/2026-11-30-avaliacao-de-agentes.md", kind: "discovery", date: "2026-11-30" });
  });

  vaultTest("arquivo inválido vira issue e erro", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await mkdir(join(root, "descobertas"));
    await writeFile(join(root, "descobertas", "2026-11-30-x.md"), "---\ntopic: x\n---\n");
    const read = await vault.readDiscovery("descobertas/2026-11-30-x.md");
    expect(read.ok).toBe(false);
    expect(vault.issues().map((i) => i.path)).toEqual(["descobertas/2026-11-30-x.md"]);
  });

  vaultTest("recusa caminhos fora de descobertas/", async (roots) => {
    const vault = createFileVault({ root: await roots.make() });
    expect((await vault.readDiscovery("perfil.md")).ok).toBe(false);
    await expect(vault.readDiscovery("descobertas/../perfil.md")).rejects.toThrow();
  });
});
