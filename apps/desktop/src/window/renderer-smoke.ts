import type { MessageBoxOptions, WebContents } from "electron";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";

const healthSchema = z.object({ pid: z.number().int(), startedAt: z.string() });
const todayScreen = `(() => {
  const section = [...document.querySelectorAll("main section[aria-label]")]
    .find((el) => ["Sessão de hoje", "Today's session"].includes(el.getAttribute("aria-label")));
  return Boolean(section?.textContent.includes("Segunda"));
})()`;

/** Três Recarregar (queda em pt, travamento em pt e em en) e Fechar na última queda. */
const reloadAnswers = 3;
const totalWarnings = reloadAnswers + 1;

/** Só no smoke instalado, com pasta temporária e a variável do ensaio. O uso normal não tem smokeDir. */
export function rendererSmokeDirectory(smokeDir: string | undefined, env: Record<string, string | undefined>): string | undefined {
  return smokeDir !== undefined && env.TINO_RENDERER_SMOKE === "1" ? smokeDir : undefined;
}

/** Responde ao aviso no lugar do clique: Recarregar nas três primeiras vezes, Fechar na última. O texto e os botões vão para o arquivo do ensaio. */
export function answerRendererWarning(dir: string, options: MessageBoxOptions): { response: number } {
  const file = join(dir, "renderer-warnings.jsonl");
  const count = existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).length : 0;
  if (count >= totalWarnings) throw new Error("Aviso de tela caída inesperado no ensaio.");
  const response = count < reloadAnswers ? 0 : 1;
  appendFileSync(file, JSON.stringify({ options, response }) + "\n");
  return { response };
}

/** Só no smoke instalado: derruba e trava a tela de verdade, recarrega no mesmo servidor e por fim escolhe Fechar no aviso em inglês. */
export async function checkRendererWindow(page: WebContents, url: string, port: number, dir: string, languageFile: string) {
  const readyUntil = Date.now() + 25_000;
  while (!existsSync(join(dir, "today-ready"))) {
    if (Date.now() > readyUntil) throw new Error("Hoje não ficou pronta para o ensaio da tela.");
    await delay(100);
  }
  const health = async () => healthSchema.parse(await (await fetch("http://127.0.0.1:" + port + "/health", { signal: AbortSignal.timeout(5_000) })).json());
  async function expectToday(name: string) {
    for (let i = 0; i < 100; i++) {
      if (await page.executeJavaScript(todayScreen).catch(() => false)) return;
      await delay(200);
    }
    throw new Error("Falha no aviso de tela caída em " + name + ": " + await page.executeJavaScript("document.body.innerText.slice(0, 500)").catch(() => "?"));
  }
  const warningsFile = join(dir, "renderer-warnings.jsonl");
  const warningCount = () => existsSync(warningsFile)
    ? readFileSync(warningsFile, "utf8").trim().split("\n").filter(Boolean).length
    : 0;

  /** Prende a página num laço infinito, espera o aviso e confere a volta da tela num renderer novo e no mesmo servidor. */
  async function hangAndReload(name: string, expectedWarnings: number) {
    const before = await health();
    const oldPid = page.getOSProcessId();
    await page.executeJavaScript("setTimeout(() => { while (true) {} }, 50); 'scheduled'");
    const detectedUntil = Date.now() + 45_000;
    let moves = 0;
    while (warningCount() < expectedWarnings) {
      if (Date.now() > detectedUntil) {
        throw new Error("O aviso de tela travada não apareceu em " + name + " (avisos=" + warningCount() + ").");
      }
      moves += 1;
      page.sendInputEvent({ type: "mouseMove", x: 200 + (moves % 100), y: 200 });
      page.sendInputEvent({ type: "keyDown", keyCode: "a" });
      page.sendInputEvent({ type: "keyUp", keyCode: "a" });
      await delay(250);
    }
    let pid = oldPid;
    const reloadedUntil = Date.now() + 20_000;
    while (pid === oldPid || pid === 0) {
      if (Date.now() > reloadedUntil) throw new Error("Recarregar não trocou o renderer travado em " + name + ".");
      await delay(100);
      pid = page.getOSProcessId();
    }
    await expectToday(name);
    const after = await health();
    if (after.pid !== before.pid || after.startedAt !== before.startedAt) throw new Error("Recarregar a tela travada trocou o servidor.");
    if (warningCount() !== expectedWarnings) {
      throw new Error("O travamento em " + name + " mostrou " + warningCount() + " avisos em vez de " + expectedWarnings + ".");
    }
    return { oldPid, pid, serverPid: after.pid, startedAt: after.startedAt };
  }

  const before = await health();
  await page.loadURL(url + "#/hoje");
  await expectToday("Hoje antes da queda");
  page.forcefullyCrashRenderer();
  await expectToday("Hoje depois de Recarregar");
  const after = await health();
  if (after.pid !== before.pid || after.startedAt !== before.startedAt) throw new Error("Recarregar a tela trocou o servidor.");
  writeFileSync(join(dir, "renderer-reloaded"), JSON.stringify({ pid: after.pid, startedAt: after.startedAt }) + "\n");
  const hungPt = await hangAndReload("tela travada em português", 2);
  writeFileSync(languageFile, JSON.stringify({ language: "en" }) + "\n");
  const hungEn = await hangAndReload("tela travada em inglês", 3);
  writeFileSync(join(dir, "renderer-unresponsive-reloaded"), JSON.stringify({ pt: hungPt, en: hungEn }) + "\n");
  page.forcefullyCrashRenderer();
  await delay(8_000);
  throw new Error("Fechar no aviso de tela caída não encerrou o Tino.");
}
