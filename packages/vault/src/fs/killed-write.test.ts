// O app encerrado à força enquanto grava: o que ele já tinha confirmado continua lá, e a próxima abertura grava normalmente.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { expect } from "vitest";
import { createFileVault } from "../create-file-vault.ts";
import { vaultTest } from "../testing/vault.test-data.ts";

const AT = "2026-11-30T10:00:00.000Z";
const DAY = "2026-11-30";

// Grava o progresso inteiro e uma linha da conversa a cada volta, e só então diz que a volta terminou.
const script = `
  const [root, service, from] = process.argv.slice(1);
  const { createFileVault } = await import(service);
  const vault = createFileVault({ root });
  const { lessons } = await vault.readProgress();
  for (let n = Number(from); ; n++) {
    lessons["curso-" + n + "/01-aula"] = { completedAt: "${AT}" };
    await vault.writeProgress({ version: 1, lessons });
    await vault.appendConversation("${DAY}", { at: "${AT}", role: "user", text: "mensagem " + n });
    process.stdout.write(n + "\\n");
  }
`;

vaultTest("encerrado à força no meio da gravação, não perde nada do que já tinha salvado", async (roots) => {
  const root = await roots.make();
  const service = new URL("../create-file-vault.ts", import.meta.url).href;
  let next = 0;
  for (const wait of [0, 3, 7, 11, 16]) {
    const child = spawn(process.execPath, ["--input-type=module", "-e", script, root, service, String(next)], { stdio: ["ignore", "pipe", "inherit"] });
    const exit = once(child, "exit");
    let output = "";
    child.stdout.on("data", (chunk) => void (output += String(chunk)));
    await Promise.race([once(child.stdout, "data"), exit]);
    expect(child.exitCode).toBeNull();
    await sleep(40 + wait);
    child.kill("SIGKILL");
    await exit;

    const confirmed = Number(output.trimEnd().split("\n").at(-1));
    const vault = createFileVault({ root });
    const progress = await vault.readProgress();
    const texts = new Set((await vault.readConversation(DAY)).map((entry) => entry.text));
    for (let n = 0; n <= confirmed; n++) {
      expect(progress.lessons).toHaveProperty([`curso-${n}/01-aula`]);
      expect(texts).toContain(`mensagem ${n}`);
    }
    // Só a linha da conversa que estava sendo escrita pode ficar cortada; arquivo inteiro, nunca.
    expect(vault.issues().filter((issue) => !issue.path.endsWith(".jsonl"))).toEqual([]);
    next = confirmed + 1;
  }
}, 60_000);
