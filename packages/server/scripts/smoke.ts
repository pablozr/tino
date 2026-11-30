import { spawn } from "node:child_process";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { boardResponseSchema, chatStreamEventSchema, healthResponseSchema, lessonResponseSchema, submitExerciseResponseSchema, todayResponseSchema } from "@tino/core";
import { send } from "../src/testing/test-server.ts";

const PORT = 47899;
const json = { "content-type": "application/json" };

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`smoke falhou: ${message}`);
}

const tmp = await mkdtemp(join(tmpdir(), "tino-smoke-"));
await cp(join(import.meta.dirname, "fixtures", "vault"), join(tmp, "dados"), { recursive: true });
const child = spawn(
  process.execPath,
  [join(import.meta.dirname, "..", "src", "main.ts"), "--data-dir", join(tmp, "dados"), "--port", String(PORT), "--tutor", "fake", "--parent", "stdin", "--index-file", join(tmp, "index.sqlite")],
  { stdio: ["pipe", "ignore", "inherit"] },
);
const exited = new Promise<number | null>((resolve) => child.once("exit", resolve));

try {
  const deadline = Date.now() + 5000;
  let ready = false;
  while (!ready && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    try {
      ready = healthResponseSchema.parse((await send(PORT, { path: "/health" })).json).index.state === "ready";
    } catch {
      // o servidor ainda não está escutando
    }
  }
  check(ready, "o índice não ficou pronto em 5 s");

  const ensured = await send(PORT, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
  check(ensured.status === 204, "POST /api/today/ensure não deu 204");
  const today = todayResponseSchema.parse((await send(PORT, { path: "/api/today" })).json);
  const items = today.session?.items ?? [];
  check(today.session?.source === "agent" && today.session.generation.state === "done", "a sessão não foi gerada pelo orientador");
  check(items[0]?.kind === "recall" && items[0].lessonRef.lessonId === "01-primeira", "o primeiro item deveria ser a revisão da aula 01");
  check(items[1]?.kind === "lesson" && items[1].lessonRef.lessonId === "02-segunda", "o segundo item deveria ser a aula 02");

  const lesson = await send(PORT, { path: "/api/courses/exemplo/lessons/01-primeira" });
  lessonResponseSchema.parse(lesson.json);
  check(!lesson.text.includes("rubric"), "a aula veio com a régua");
  const submit = await send(PORT, { method: "POST", path: "/api/courses/exemplo/lessons/01-primeira/exercise", headers: json, body: '{"option":2,"elapsedMs":1000}' });
  const submitted = submitExerciseResponseSchema.safeParse(submit.json);
  check(submitted.success, "o envio do exercício não devolveu a avaliação e a régua");
  check(submitted.data?.assessment.status === "corrigida", "a avaliação não ficou corrigida pelo corretor de teste");

  const chat = await send(PORT, { method: "POST", path: "/api/chat", headers: json, body: '{"message":"oi"}' });
  const events = chat.text.split("\n").filter(Boolean).map((line) => chatStreamEventSchema.parse(JSON.parse(line)));
  check(events.some((e) => e.type === "text") && events.at(-1)?.type === "done", "o chat não terminou com texto e done");

  check(boardResponseSchema.parse((await send(PORT, { path: "/api/board" })).json).pending > 0, "o quadro não tem pendências");
  check((await send(PORT, { path: "/health", headers: { origin: "http://evil.example" } })).status === 403, "Origin estranho não foi recusado");
  check((await send(PORT, { path: "/health", headers: { host: `evil.example:${PORT}` } })).status === 403, "Host estranho não foi recusado");
  check((await send(PORT, { method: "POST", path: "/api/chat", body: '{"message":"oi"}' })).status === 415, "POST sem content-type não deu 415");

  child.stdin.end();
  const code = await Promise.race([exited, new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 2000))]);
  check(code === 0, `o servidor não encerrou em 2 s ao fechar o stdin (saída: ${String(code)})`);
  console.log("smoke ok");
} finally {
  child.kill();
  await exited;
  await rm(tmp, { recursive: true, force: true });
}
