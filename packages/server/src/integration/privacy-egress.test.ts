import { readdir, readFile } from "node:fs/promises";
import { Socket } from "node:net";
import { join } from "node:path";
import { chatStreamEventSchema, todayResponseSchema } from "@tino/core";
import express from "express";
import { expect, it, vi } from "vitest";
import { createFakeQuery } from "../../../agent/src/runtime/claude/fake-query.test-data.ts";
import { assistantText, resultMessage } from "../../../agent/src/runtime/claude/sdk-messages.test-data.ts";
import { compose } from "../compose.ts";
import { loadConfig } from "../config/load-config.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";

const { queryFn, lookup } = vi.hoisted(() => ({ queryFn: vi.fn(), lookup: vi.fn() }));
vi.mock("../../../agent/src/runtime/claude/query-fn.ts", () => ({ defaultQueryFn: queryFn }));
vi.mock("node:dns/promises", () => ({ lookup }));

it("mantém o cofre e os registros locais, com modelo simulado e web só no link solicitado", async ({ onTestFinished }) => {
  const vaults = createTempVaults();
  const exercise = Promise.all([vaults.make(), vaults.makePreferenceDir()])
    .then(([{ root }, preferenceDir]) => checkPrivacyEgress(root, preferenceDir));
  onTestFinished(async () => {
    // O timeout do Vitest não cancela o corpo. Espere o app fechar o SQLite antes de remover o cofre.
    await Promise.allSettled([exercise]);
    vi.restoreAllMocks();
    await vaults.cleanup();
  });
  await exercise;
});

async function checkPrivacyEgress(root: string, preferenceDir: string): Promise<void> {
  const { port, close } = await startTestServer(() => express());
  await close();
  const logDir = join(root, "logs");
  const config = loadConfig([
    "--port", String(port), "--data-dir", root, "--log-dir", logDir,
    "--index-file", join(root, "index.sqlite"), "--engine-preference-dir", preferenceDir, "--rebuild-index",
  ], {});
  if (!config.ok) throw new Error(config.error.message);
  expect(config.value.tutor).toBe("claude");

  // Só a fronteira do SDK é simulada. Sessão, ferramentas do cofre e registro usam a composição real.
  const lessonRef = { courseId: "exemplo", lessonId: "02-segunda" };
  const session = createFakeQuery([[
    { tool: "propose_session", input: { rationale: "Estudar a segunda aula.", items: [{ kind: "lesson", lessonRef }] } },
    resultMessage(),
  ]]);
  const chat = createFakeQuery([[
    { tool: "read_lesson", input: { ...lessonRef, lessonId: "01-primeira" } },
    assistantText("Resposta fictícia."),
    resultMessage(),
  ]]);
  queryFn.mockImplementationOnce(session.queryFn).mockImplementationOnce(chat.queryFn);

  const outbound: string[] = [];
  lookup.mockImplementation(async (host: string) => {
    outbound.push(`DNS ${host}`);
    throw new Error("DNS bloqueado pelo teste");
  });
  const connect = Socket.prototype.connect;
  vi.spyOn(Socket.prototype, "connect").mockImplementation(function (this: Socket, ...args: unknown[]) {
    // node:http pode passar a tupla de argumentos já normalizada.
    const [target, host] = Array.isArray(args[0]) ? args[0] : args;
    const destination = typeof target === "number"
      ? `${host ?? "localhost"}:${target}`
      : typeof target === "object" && target !== null && "port" in target
        ? `${"host" in target ? target.host : "localhost"}:${target.port}`
        : String(target);
    if (destination === `127.0.0.1:${port}`) return Reflect.apply(connect, this, args);
    outbound.push(destination);
    throw new Error(`Conexão bloqueada pelo teste: ${destination}`);
  });

  const app = compose(config.value, () => {});
  const post = (path: string, body: object) => send(port, {
    path, method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  try {
    await app.start();
    expect((await post("/api/today/ensure", {})).status).toBe(204);
    const today = todayResponseSchema.parse((await send(port, { path: "/api/today" })).json);
    expect(today.session?.generation.state).toBe("done");
    expect(session.calls[0]?.options.tools).toEqual([]);

    const response = await post("/api/chat", { message: "Revise a primeira aula comigo.", context: { courseId: "exemplo" } });
    expect(response.status).toBe(200);
    const events = response.text.trim().split("\n").map((line) => chatStreamEventSchema.parse(JSON.parse(line)));
    expect(events.at(-1)?.type).toBe("done");
    expect(chat.received[0]).toContain("Revise a primeira aula comigo.");
    expect(chat.toolOutcomes[0]?.text).toContain("cursos/exemplo/01-primeira.md");
    expect(queryFn).toHaveBeenCalledTimes(2);

    // Espera a gravação assíncrona de ambos os registros antes de avaliar o tráfego.
    await vi.waitFor(async () => {
      const files = await readdir(logDir);
      const logs = (await Promise.all(files.map((file) => readFile(join(logDir, file), "utf8")))).join("\n");
      expect(logs).toContain('"kind":"session"');
      expect(logs).toContain('"kind":"chat-turn"');
    });
    expect((await post("/api/saved", { text: "Nota privada fictícia" })).status).toBe(201);
    expect(outbound).toEqual([]);

    // IP reservado para exemplos. A tentativa é registrada e bloqueada antes de abrir a conexão.
    expect((await post("/api/saved", { text: "http://192.0.2.1/aula" })).status).toBe(201);
    await vi.waitFor(() => expect(outbound).toEqual(["192.0.2.1:80"]));
  } finally {
    await app.stop();
  }
  expect(outbound).toEqual(["192.0.2.1:80"]);
}
