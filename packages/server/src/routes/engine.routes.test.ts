import { enginesResponseSchema } from "@tino/core";
import { chmod, mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { expect, it } from "vitest";
import { createApp } from "../http/create-app.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { engineRoutes } from "./engine.routes.ts";

it("lista os motores e identifica a instalação do Codex só pelo executável no PATH", async () => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-engines-"));
  const windows = process.platform === "win32";
  const name = windows ? "codex.cmd" : "codex";
  const directory = join(fixture.path, "cli bin");
  const installOnPath = windows ? `"${directory}"` : directory;
  const path = [join(fixture.path, "missing"), "", fixture.path, installOnPath].join(delimiter);
  await mkdir(join(fixture.path, name)); // Um diretório com o mesmo nome não é executável.
  await mkdir(directory);
  const executable = join(directory, name);
  const server = await startTestServer((port) =>
    createApp({ port, devOrigins: false, webDist: null, log: () => {}, routers: [engineRoutes(() => path)] }),
  );
  const claude = { id: "claude", name: "Claude", status: "available" };
  try {
    const absent = await send(server.port, { path: "/api/engines" });
    expect(absent.status).toBe(200);
    expect(enginesResponseSchema.parse(absent.json)).toEqual({
      engines: [claude, { id: "codex", name: "Codex", status: "not_installed" }],
    });

    // Um arquivo vazio basta. A rota consulta metadados, sem invocar a CLI ou precisar de login.
    await writeFile(executable, "", { mode: 0o600 });
    if (!windows) {
      const nonExecutable = await send(server.port, { path: "/api/engines" });
      expect(nonExecutable.json).toEqual(absent.json);
      await chmod(executable, 0o700);
    }
    const present = await send(server.port, { path: "/api/engines" });
    expect(present.status).toBe(200);
    expect(present.headers["cache-control"]).toBe("no-store");
    expect(present.json).toEqual({
      engines: [claude, { id: "codex", name: "Codex", status: "installed" }],
    });
  } finally {
    await server.close();
  }
});
