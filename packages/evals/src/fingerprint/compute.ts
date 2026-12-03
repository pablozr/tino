import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { BEHAVIOR_INPUTS, listInputFiles } from "./behavior-inputs.ts";

const agentPackageSchema = z.object({ dependencies: z.object({ "@anthropic-ai/claude-agent-sdk": z.string() }) });
const caseVaultSchema = z.object({ vault: z.string().min(1) });

function sha256(text: string, length: number): string {
  return createHash("sha256").update(text.replaceAll("\r\n", "\n")).digest("hex").slice(0, length);
}

/** Versão do Agent SDK declarada no pacote do agente. */
export async function readSdkVersion(repoRoot: string): Promise<string> {
  const agentPackage = agentPackageSchema.parse(JSON.parse(await readFile(join(repoRoot, "packages", "agent", "package.json"), "utf8")));
  return agentPackage.dependencies["@anthropic-ai/claude-agent-sdk"];
}

/** Hash por entrada de comportamento (12 hex) e `combined` (16 hex) dos pares `caminho:hash` ordenados. */
export async function computeFingerprint(repoRoot: string, inputs: Parameters<typeof listInputFiles>[1][] = BEHAVIOR_INPUTS) {
  const files: Record<string, string> = {};
  for (const entry of inputs) {
    for (const path of await listInputFiles(repoRoot, entry)) files[path] = sha256(await readFile(join(repoRoot, path), "utf8"), 12);
  }
  const sdk = await readSdkVersion(repoRoot);
  files[`sdk:${sdk}`] = sha256(sdk, 12);
  const combined = sha256(
    Object.keys(files)
      .sort()
      .map((path) => `${path}:${files[path]}\n`)
      .join(""),
    16,
  );
  return { combined, files };
}

/** Hash por caso (`id` do arquivo): o YAML do caso mais todos os arquivos da fixture de vault que ele usa. */
export async function computeCaseHashes(evalsDir: string): Promise<Record<string, string>> {
  const casesDir = join(evalsDir, "cases");
  const hashes: Record<string, string> = {};
  for (const file of (await readdir(casesDir, { recursive: true })).filter((name) => name.endsWith(".case.yaml")).sort()) {
    const text = await readFile(join(casesDir, file), "utf8");
    const { vault } = caseVaultSchema.parse(parse(text));
    const vaultDir = join(evalsDir, "fixtures", "vaults", vault);
    const lines = [`case:${sha256(text, 12)}`];
    for (const name of (await readdir(vaultDir, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile())) {
      const path = join(name.parentPath, name.name);
      lines.push(`${path.slice(vaultDir.length + 1).replaceAll("\\", "/")}:${sha256(await readFile(path, "utf8"), 12)}`);
    }
    hashes[file.replace(/^.*[\\/]/, "").replace(/\.case\.yaml$/, "")] = sha256(lines.sort().join("\n"), 16);
  }
  return hashes;
}
