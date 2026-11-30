const { app, BrowserWindow, Tray, Menu, protocol, net, utilityProcess } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { spawn, execFileSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");

const here = __dirname;
const distDir = path.resolve(here, "..", "study-spike", "dist");
const agentDir = path.resolve(here, "..", "agent");
const iconPath = path.resolve(here, "..", "study-spike", "src-tauri", "icons", "32x32.png");
const agentLog = path.join(here, "agent.log");
const selftestLog = path.join(here, "selftest.log");
const SERVER = process.env.SPIKE_SERVER === "utility" ? "utility" : "node";
const HEALTH = "http://127.0.0.1:47821/health";

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
let tray = null;
let child = null; // { kind, pid, stop() }
let quitting = false;

function startServer() {
  const logFd = fs.openSync(agentLog, "a");
  if (SERVER === "node") {
    const p = spawn("node", ["server.ts"], {
      cwd: agentDir,
      stdio: ["pipe", logFd, logFd],
      windowsHide: true,
    });
    p.on("error", (e) => fs.appendFileSync(agentLog, `spawn error: ${e.message}\n`));
    child = {
      kind: "node",
      pid: p.pid,
      exited: false,
      stop() {
        try { p.stdin.end(); } catch {}
        setTimeout(() => {
          if (p.exitCode === null) {
            try { execFileSync("taskkill", ["/PID", String(p.pid), "/T", "/F"], { stdio: "ignore" }); } catch {}
          }
        }, 2000).unref?.();
      },
      proc: p,
    };
  } else {
    const entry = process.env.SPIKE_UTILITY_ENTRY || path.join(agentDir, "server.ts");
    const p = utilityProcess.fork(entry, [], {
      cwd: agentDir,
      env: { ...process.env, SPIKE_NO_STDIN_EXIT: "1" },
      stdio: "pipe",
      serviceName: "study-agent",
    });
    p.stdout.on("data", (d) => fs.appendFileSync(agentLog, d));
    p.stderr.on("data", (d) => fs.appendFileSync(agentLog, d));
    p.on("exit", (c) => fs.appendFileSync(agentLog, `utility exit ${c}\n`));
    child = { kind: "utility", get pid() { return p.pid; }, stop() { p.kill(); }, proc: p };
  }
  fs.appendFileSync(agentLog, `[shell] servidor ${SERVER} iniciado pid=${child.pid}\n`);
}

function stopServerAndExit() {
  if (!child) return app.exit(0);
  const c = child;
  child = null;
  c.stop();
  const pid = c.pid;
  const t0 = Date.now();
  const timer = setInterval(() => {
    let alive = true;
    try { process.kill(pid, 0); } catch { alive = false; }
    if (!alive || Date.now() - t0 > 3000) {
      clearInterval(timer);
      fs.appendFileSync(agentLog, `[shell] filho pid=${pid} ${alive ? "ainda vivo" : "saiu"} apos ${Date.now() - t0}ms\n`);
      app.exit(0);
    }
  }, 100);
}

function showWindow() {
  if (!win) return;
  win.show();
  win.focus();
}

function registerAppProtocol() {
  protocol.handle("app", (request) => {
    const url = new URL(request.url);
    if (url.host !== "study") return new Response("not found", { status: 404 });
    let rel = decodeURIComponent(url.pathname);
    if (rel === "/" || rel === "") rel = "/index.html";
    const full = path.resolve(distDir, "." + rel);
    if (full !== distDir && !full.startsWith(distDir + path.sep)) {
      return new Response("forbidden", { status: 403 });
    }
    return net.fetch(pathToFileURL(full).toString());
  });
}

async function selftest() {
  const lines = [];
  const log = (s) => lines.push(s);
  try {
    log(`start ${new Date().toISOString()} server=${SERVER} serverPid=${child && child.pid}`);
    log(`window.isVisible=${win.isVisible()}`);
    let health = null;
    for (let i = 0; i < 60 && !health; i++) {
      try {
        const r = await net.fetch(HEALTH);
        if (r.ok) health = await r.json();
      } catch {}
      if (!health) await new Promise((r) => setTimeout(r, 500));
    }
    log(`health=${health ? JSON.stringify({ ok: health.ok, pid: health.pid, node: health.node }) : "FALHOU"}`);
    const delay = Number(process.env.SPIKE_SELFTEST_DELAY_MS || 0);
    if (delay) await new Promise((r) => setTimeout(r, delay));
    const prompt = process.env.SPIKE_PROMPT || "responda só: ok";
    const code = `(async () => {
      const out = { origin: location.origin, events: [] };
      const res = await fetch("http://127.0.0.1:47821/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: ${JSON.stringify(prompt)} }),
      });
      out.status = res.status;
      const text = await res.text();
      let deltas = 0, textLen = 0;
      for (const l of text.split("\\n")) {
        if (!l.trim()) continue;
        try {
          const ev = JSON.parse(l);
          if (ev.type === "delta") { deltas++; textLen += ev.text.length; }
          else out.events.push(ev);
        } catch { out.events.push({ unparsed: l.slice(0, 80) }); }
      }
      out.deltas = deltas; out.textLen = textLen;
      return out;
    })()`;
    log(`chat inicio ${new Date().toISOString()}`);
    const r = await win.webContents.executeJavaScript(code);
    log(`origin da pagina=${r.origin} status HTTP=${r.status} deltas=${r.deltas} chars=${r.textLen}`);
    for (const ev of r.events) {
      if (ev.type === "init") log(`init apiKeySource=${ev.apiKeySource} model=${ev.model}`);
      else if (ev.type === "result") log(`result is_error=${ev.is_error} duration_ms=${ev.duration_ms} subtype=${ev.subtype}`);
      else log(`outro evento: ${JSON.stringify(ev).slice(0, 200)}`);
    }
    log(`window.isVisible(fim)=${win.isVisible()}`);
  } catch (e) {
    log(`ERRO: ${e && e.stack ? e.stack : e}`);
  }
  log(`fim ${new Date().toISOString()}`);
  fs.writeFileSync(selftestLog, lines.join("\n") + "\n");
}

app.on("second-instance", showWindow);

app.whenReady().then(() => {
  registerAppProtocol();
  startServer();

  win = new BrowserWindow({
    width: 720,
    height: 560,
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  win.setMenuBarVisibility(false);
  win.on("close", (e) => {
    if (!quitting) {
      e.preventDefault();
      win.hide();
    }
  });

  tray = new Tray(iconPath);
  tray.setToolTip("Study spike");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Abrir", click: showWindow },
      { label: "Sair", click: () => app.quit() },
    ]),
  );
  tray.on("click", showWindow);

  win.loadURL("app://study/index.html");
  if (process.env.SPIKE_SHOW === "1") win.once("ready-to-show", () => win.show());
  if (process.env.SPIKE_AUTOQUIT_MS) setTimeout(() => app.quit(), Number(process.env.SPIKE_AUTOQUIT_MS));
  if (process.env.SPIKE_SELFTEST === "1") {
    win.webContents.once("did-finish-load", () => selftest());
  }
});

app.on("before-quit", (e) => {
  if (quitting) return;
  quitting = true;
  e.preventDefault();
  stopServerAndExit();
});

app.on("window-all-closed", () => {});
