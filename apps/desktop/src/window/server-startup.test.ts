import { EventEmitter, once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { expect, it, onTestFinished, vi } from "vitest";
import { createServerSupervisor } from "../server/server-supervisor";
import { serverStartup } from "./server-startup";

const home = "app://tino/index.html";

it("com a porta ocupada, avisa na janela e só abre o app após Tentar de novo", async () => {
  const dir = await mkdtemp(join(tmpdir(), "tino-inicio-"));
  const other = createServer((_req, res) => res.end("outro programa"));
  other.listen(0, "127.0.0.1");
  await once(other, "listening");
  const { port } = other.address() as AddressInfo;
  const server = createServer((_req, res) => res.end(JSON.stringify({ app: "tino", pid: process.pid })));
  let url = "";
  const startup = serverStartup(port, home, () => supervisor.start());
  const supervisor = createServerSupervisor({
    entry: "main.mjs", args: ["--data-dir", dir, "--tutor", "fake"], port, fetch,
    logFile: join(dir, "server.log"),
    pollMs: 10,
    onState(state) { url = startup.page(state) ?? url; },
    fork() {
      const child = new EventEmitter();
      server.once("error", (error: NodeJS.ErrnoException) => child.emit("exit", error.code === "EADDRINUSE" ? 3 : 1));
      server.listen(port, "127.0.0.1");
      return Object.assign(child, {
        pid: process.pid, stdout: null, stderr: null,
        kill: () => child.emit("exit", 1),
        postMessage(message: unknown) {
          if (isDeepStrictEqual(message, { type: "shutdown" })) server.close(() => child.emit("exit", 0));
        },
      });
    },
  });
  onTestFinished(async () => {
    other.close();
    await supervisor.stop();
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  supervisor.start();
  await vi.waitFor(() => expect(decodeURIComponent(url)).toContain(`A porta ${port} está ocupada`), { timeout: 4000 });
  const html = decodeURIComponent(url);
  expect(html).toContain('<button type="submit">Tentar de novo</button>');
  const action = html.match(/<form action="([^"]+)"/)?.[1];
  expect(action).toBeTruthy();
  await new Promise<void>((resolve) => other.close(() => resolve()));
  expect(startup.handleNavigation(action + "?")).toBe(true);
  await vi.waitFor(() => expect(url).toBe(home), { timeout: 4000 });
});

it("oferece nova tentativa se o processo falhar e não dispara duas vezes", () => {
  const retry = vi.fn();
  const startup = serverStartup(47821, home, retry);
  const html = decodeURIComponent(startup.page("crashed")!);
  expect(html).toContain("O Tino não conseguiu iniciar o servidor local");
  expect(html).toContain("Tentar de novo");
  expect(startup.handleNavigation(home)).toBe(false);
  startup.handleNavigation("app://tino/retry-server");
  startup.handleNavigation("app://tino/retry-server");
  expect(retry).toHaveBeenCalledOnce();
  expect(startup.page("reused")).toBe(home);
  expect(startup.page("crashed")).toBeNull();
});

it.each(["ready", "reused"] as const)("preserva Configurações no ensaio de atualização após nova tentativa (%s)", (state) => {
  const destination = `${home}?port=47821#/configuracoes`;
  const retry = vi.fn();
  const startup = serverStartup(47821, destination, retry);
  expect(startup.page("starting")).toMatch(/^data:/);
  expect(startup.page("crashed")).toMatch(/^data:/);
  expect(startup.handleNavigation("app://tino/retry-server")).toBe(true);
  expect(retry).toHaveBeenCalledOnce();
  expect(startup.page("starting")).toMatch(/^data:/);
  expect(startup.page(state)).toBe(destination);
});

it("em inglês mostra a abertura, a porta ocupada e a falha do servidor no idioma escolhido", () => {
  const retry = vi.fn();
  const startup = serverStartup(47821, home, retry, () => "en");
  const starting = decodeURIComponent(startup.page("starting")!);
  expect(starting).toContain('lang="en-US"');
  expect(starting).toContain("<h1>Opening Tino.</h1>");
  expect(starting).not.toContain("Abrindo o Tino");
  const busy = decodeURIComponent(startup.page("port-busy")!);
  expect(busy).toContain('lang="en-US"');
  expect(busy).toContain("<h1>Tino couldn't start the local server</h1>");
  expect(busy).toContain("Port 47821 is in use. Close the program using that port and try again.");
  expect(busy).toContain('<button type="submit">Try again</button>');
  expect(busy).not.toContain("Tentar de novo");
  const crashed = decodeURIComponent(startup.page("crashed")!);
  expect(crashed).toContain('lang="en-US"');
  expect(crashed).toContain("Try again. If the problem continues, choose Quit on the Tino icon near the clock and open the app again.");
  expect(crashed).toContain('<button type="submit">Try again</button>');
  expect(crashed).not.toContain("O Tino n");
  expect(startup.handleNavigation("app://tino/retry-server")).toBe(true);
  expect(retry).toHaveBeenCalledOnce();
  expect(startup.page("ready")).toBe(home);
});

it.each(["starting", "port-busy", "crashed"] as const)("a tela %s segue o tema do Windows", (state) => {
  const html = decodeURIComponent(serverStartup(47821, home, vi.fn()).page(state)!);
  expect(html).toContain("background:var(--bg);color:var(--text)");
  expect(html).toContain(":root{color-scheme:light dark;--bg:#0E0C0B;--text:#EDE7DF;");
  expect(html).toContain("@media (prefers-color-scheme:light){:root{--bg:#FDFDFD;--text:#171717;");
});

it("acompanha a troca de idioma entre as telas de espera", () => {
  let language: "pt" | "en" = "pt";
  const startup = serverStartup(47821, home, vi.fn(), () => language);
  const starting = decodeURIComponent(startup.page("starting")!);
  expect(starting).toContain('lang="pt-BR"');
  expect(starting).toContain("<h1>Abrindo o Tino…</h1>");
  language = "en";
  const crashed = decodeURIComponent(startup.page("crashed")!);
  expect(crashed).toContain('lang="en-US"');
  expect(crashed).toContain("<h1>Tino couldn't start the local server</h1>");
});
