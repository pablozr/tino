import type { WebContents } from "electron";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

/** Só no smoke instalado, com cofre temporário e tutor fake. A API local continua acessível. */
export async function checkOfflineWindow(page: WebContents, url: string, port: number, dir: string) {
  const local = "http://127.0.0.1:" + port;
  const signal = AbortSignal.timeout(20_000);
  while (!existsSync(join(dir, "today-ready"))) {
    signal.throwIfAborted();
    await delay(100);
  }
  page.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (request, respond) => {
    respond({ cancel: new URL(request.url).origin !== local });
  });
  page.session.registerPreloadScript({
    type: "frame", filePath: join(__dirname, "offline-preload.js"),
  });

  async function expectScreen(name: string, condition: string) {
    for (let i = 0; i < 40; i++) {
      if (await page.executeJavaScript(`!navigator.onLine && Boolean(${condition})`).catch(() => false)) return;
      await delay(200);
    }
    throw new Error("Falha sem internet em " + name + ": " + await page.executeJavaScript("document.body.innerText.slice(0, 500)").catch(() => "?"));
  }

  await page.loadURL(url + "#/hoje");
  await expectScreen("Hoje", `document.querySelector('main section[aria-label="Sessão de hoje"]')?.textContent.includes("Segunda")`);
  await page.executeJavaScript('location.hash = "#/aula/exemplo/01-primeira"');
  await expectScreen("aula local", 'document.querySelector("main")?.innerText.includes("Explicação de Primeira.")');
  await page.executeJavaScript('location.hash = "#/orientador"');
  await expectScreen("Conversa", 'document.querySelector("main textarea") && /Sem internet[\\s\\S]*enviar quando a conexão voltar/i.test(document.querySelector("main").innerText)');

  writeFileSync(join(dir, "preferences", "language.json"), JSON.stringify({ language: "en" }) + "\n");
  await page.executeJavaScript('localStorage.setItem("tino-language", "en")').catch(() => {});
  page.reload();
  const englishNotice = `document.querySelector("main textarea") && /You're offline[\\s\\S]*send when the connection is back/i.test(document.querySelector("main").innerText)`;
  await expectScreen("Conversa em inglês", englishNotice);
}
