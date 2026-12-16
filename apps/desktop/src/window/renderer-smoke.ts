import type { MessageBoxOptions, WebContents } from "electron";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";

const healthSchema = z.object({ pid: z.number().int(), startedAt: z.string() });
const todayScreen = `Boolean(document.querySelector('main section[aria-label="Sessão de hoje"]')?.innerText.includes("Segunda"))`;

/** Só no smoke instalado, com pasta temporária e a variável do ensaio. O uso normal não tem smokeDir. */
export function rendererSmokeDirectory(smokeDir: string | undefined, env: Record<string, string | undefined>): string | undefined {
  return smokeDir !== undefined && env.TINO_RENDERER_SMOKE === "1" ? smokeDir : undefined;
}

/** Responde ao aviso no lugar do clique: primeiro Recarregar, depois Fechar. O texto e os botões vão para o arquivo do ensaio. */
export function answerRendererWarning(dir: string, options: MessageBoxOptions): { response: number } {
  const file = join(dir, "renderer-warnings.jsonl");
  const count = existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).length : 0;
  if (count >= 2) throw new Error("Aviso de tela caída inesperado no ensaio.");
  const response = count === 0 ? 0 : 1;
  appendFileSync(file, JSON.stringify({ options, response }) + "\n");
  return { response };
}

/** Só no smoke instalado: derruba a tela, recarrega no mesmo servidor e depois escolhe Fechar no aviso em inglês. */
export async function checkRendererWindow(page: WebContents, url: string, port: number, dir: string, languageFile: string) {
  const signal = AbortSignal.timeout(25_000);
  while (!existsSync(join(dir, "today-ready"))) {
    signal.throwIfAborted();
    await delay(100);
  }
  const health = async () => healthSchema.parse(await (await fetch("http://127.0.0.1:" + port + "/health", { signal })).json());
  async function expectToday(name: string) {
    for (let i = 0; i < 100; i++) {
      if (await page.executeJavaScript(todayScreen).catch(() => false)) return;
      await delay(200);
    }
    throw new Error("Falha no aviso de tela caída em " + name + ": " + await page.executeJavaScript("document.body.innerText.slice(0, 500)").catch(() => "?"));
  }

  const before = await health();
  await page.loadURL(url + "#/hoje");
  await expectToday("Hoje antes da queda");
  page.forcefullyCrashRenderer();
  await expectToday("Hoje depois de Recarregar");
  const after = await health();
  if (after.pid !== before.pid || after.startedAt !== before.startedAt) throw new Error("Recarregar a tela trocou o servidor.");
  writeFileSync(join(dir, "renderer-reloaded"), JSON.stringify({ pid: after.pid, startedAt: after.startedAt }) + "\n");
  writeFileSync(languageFile, JSON.stringify({ language: "en" }) + "\n");
  page.forcefullyCrashRenderer();
  await delay(8_000);
  throw new Error("Fechar no aviso de tela caída não encerrou o Tino.");
}
