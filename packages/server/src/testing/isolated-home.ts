import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll } from "vitest";

// Nenhum teste pode gravar na pasta do Tino de quem roda a suíte. A pasta do usuário é trocada por uma temporária,
// inclusive para `homedir()`, e o arquivo de teste falha se algo aparecer na pasta padrão do Tino.
const home = await mkdtemp(join(tmpdir(), "tino-test-home-"));
const localAppData = join(home, "AppData", "Local");
Object.assign(process.env, { USERPROFILE: home, HOME: home, LOCALAPPDATA: localAppData });

afterAll(async () => {
  const leaked = existsSync(join(localAppData, "Tino"));
  await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  if (leaked) throw new Error("Este teste gravou na pasta padrão do Tino. Passe --engine-preference-dir, --log-dir e --index-file temporários.");
});
