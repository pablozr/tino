import { useEffect, useRef, useState } from "react";
import "./App.css";

const BASE = "http://127.0.0.1:47821";

type Health = { pid: number; apiKeyWasSet: boolean; authTokenWasSet: boolean };

function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const healthy = useRef(false);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch(`${BASE}/health`);
        const h = (await r.json()) as Health;
        healthy.current = true;
        if (!stop) setHealth(h);
      } catch {
        healthy.current = false;
        if (!stop) setHealth(null);
      }
    };
    tick();
    const id = setInterval(() => {
      if (!healthy.current) tick();
    }, 1000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, []);

  async function send() {
    const message = input.trim();
    if (!message || busy) return;
    setBusy(true);
    setOutput("");
    setError("");
    setStatus("enviando…");
    const t0 = performance.now();
    let firstDelta: number | null = null;
    try {
      const res = await fetch(`${BASE}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message }),
      });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      const handle = (line: string) => {
        if (!line.trim()) return;
        const ev = JSON.parse(line);
        if (ev.type === "delta") {
          if (firstDelta === null) {
            firstDelta = performance.now() - t0;
          }
          setOutput((o) => o + ev.text);
        } else if (ev.type === "init") {
          setStatus(`apiKeySource: ${ev.apiKeySource}, modelo: ${ev.model}`);
        } else if (ev.type === "result") {
          setStatus(
            `result: is_error=${ev.is_error}, duration_ms=${ev.duration_ms}, 1o delta=${
              firstDelta === null ? "-" : Math.round(firstDelta) + "ms"
            }`,
          );
        } else if (ev.type === "error") {
          setError(ev.message);
        }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        lines.forEach(handle);
      }
      handle(buf);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app">
      <div className="status">
        {health ? `agente: conectado (pid ${health.pid})` : "agente: aguardando…"}
      </div>
      {health && (health.apiKeyWasSet || health.authTokenWasSet) && (
        <div className="error">
          ANTHROPIC_API_KEY/AUTH_TOKEN encontrada no ambiente: removida do agente; verifique
        </div>
      )}
      <textarea
        value={input}
        rows={3}
        placeholder="Mensagem (Enter envia, Shift+Enter quebra linha)"
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
      />
      <button onClick={send} disabled={busy}>
        Enviar
      </button>
      <pre className="out">{output}</pre>
      {error && <div className="error">{error}</div>}
      <div className="status">{status}</div>
    </main>
  );
}

export default App;
