import type { WebContents } from "electron";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";

/** Só no smoke instalado, com cofre temporário e tutor fake. A API local continua acessível. */
export async function checkOfflineWindow(page: WebContents, url: string, port: number) {
  const local = "http://127.0.0.1:" + port;
  // A janela oculta não dispara a geração automática da sessão ao ganhar visibilidade.
  const health = z.object({ index: z.object({ state: z.string() }) });
  const signal = AbortSignal.timeout(10_000);
  while (health.parse(await (await fetch(local + "/health", { signal, headers: { connection: "close" } })).json()).index.state !== "ready") {
    await delay(200);
  }
  const response = await fetch(local + "/api/today/ensure", {
    signal, method: "POST", headers: { connection: "close", "content-type": "application/json" }, body: "{}",
  });
  if (!response.ok) throw new Error("Falha ao preparar Hoje: " + response.status);
  page.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (request, respond) => {
    respond({ cancel: new URL(request.url).origin !== local });
  });
  page.debugger.attach();
  await page.debugger.sendCommand("Network.overrideNetworkState", {
    offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0, connectionType: "none",
  });

  async function expectScreen(name: string, condition: string) {
    for (let i = 0; i < 40; i++) {
      if (await page.executeJavaScript(`!navigator.onLine && Boolean(${condition})`)) return;
      await delay(200);
    }
    throw new Error("Falha sem internet em " + name + ": " + await page.executeJavaScript("document.body.innerText.slice(0, 500)"));
  }

  await page.loadURL(url + "#/hoje");
  await expectScreen("Hoje", `document.querySelector('main section[aria-label="Sessão de hoje"]')?.innerText.includes("Segunda")`);
  await page.executeJavaScript('location.hash = "#/aula/exemplo/01-primeira"');
  await expectScreen("aula local", 'document.querySelector("main")?.innerText.includes("Explicação de Primeira.")');
  await page.executeJavaScript('location.hash = "#/orientador"');
  await expectScreen("Conversa", 'document.querySelector("main textarea") && /Sem internet[\\s\\S]*enviar quando a conexão voltar/i.test(document.querySelector("main").innerText)');
}
