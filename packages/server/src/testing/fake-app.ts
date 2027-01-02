import { join } from "node:path";
import express from "express";
import { compose } from "../compose.ts";
import { loadConfig } from "../config/load-config.ts";
import type { createTempVaults } from "./temp-vault.ts";
import { send, startTestServer } from "./test-server.ts";

/** O app inteiro sobre um cofre temporário, com o orientador falso. */
export async function openFakeApp(vaults: ReturnType<typeof createTempVaults>, root: string) {
  const preferenceDir = await vaults.makePreferenceDir();
  const { port, close } = await startTestServer(() => express());
  await close();
  const config = loadConfig(["--port", String(port), "--data-dir", root, "--tutor", "fake", "--engine-preference-dir", preferenceDir, "--log-dir", join(preferenceDir, "logs"), "--index-file", join(preferenceDir, "index.sqlite")], {});
  if (!config.ok) throw new Error(config.error.message);
  const app = compose(config.value, () => {});
  await app.start();
  return {
    stop: () => app.stop(),
    call: (method: string, path: string, body: unknown = {}) =>
      send(port, { method, path: `/api/${path}`, ...(method === "GET" ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) }),
  };
}
