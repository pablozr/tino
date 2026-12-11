import type { EnginesResponse } from "@tino/core";
import { Router } from "express";
import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { delimiter, isAbsolute, join } from "node:path";

async function hasCodexOnPath(path: string | undefined): Promise<boolean> {
  const windows = process.platform === "win32";
  const names = windows ? ["codex.exe", "codex.cmd", "codex.bat", "codex.com"] : ["codex"];
  for (const entry of (path ?? "").split(delimiter)) {
    const directory = windows ? entry.replace(/^"(.*)"$/, "$1") : entry;
    // Ignore entradas relativas e caminhos UNC no PATH.
    if (!isAbsolute(directory) || (windows && !/^[a-z]:[\\/]/i.test(directory))) continue;
    for (const name of names) {
      const candidate = join(directory, name);
      try {
        if (!(await stat(candidate)).isFile()) continue;
        await access(candidate, constants.X_OK);
        return true;
      } catch {
        // Candidato ausente ou inacessível. Continue procurando no PATH.
      }
    }
  }
  return false;
}

export function engineRoutes(getPath = () => process.env.PATH): Router {
  const router = Router();
  router.get("/api/engines", async (_req, res) => {
    const installed = await hasCodexOnPath(getPath());
    const body: EnginesResponse = {
      engines: [
        { id: "claude", name: "Claude", status: "available" },
        { id: "codex", name: "Codex", status: installed ? "installed" : "not_installed" },
      ],
    };
    res.set("Cache-Control", "no-store").json(body);
  });
  return router;
}
