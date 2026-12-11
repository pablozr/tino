import type { EnginesResponse, ModelConfig } from "@tino/core";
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

export function engineRoutes(models: ModelConfig, getPath = () => process.env.PATH): Router {
  // A rota oferece um subconjunto estável de níveis para o seletor, sem consultar as contas.
  const efforts: EnginesResponse["engines"][number]["models"][number]["efforts"] = ["default", "low", "medium", "high"];
  const defaultEffort: typeof efforts = ["default"];
  const claudeModels = [...new Set([models.chat, ...Object.values(models)])].map((id) => ({
    id,
    // Aliases sem versão fixa e IDs fora do catálogo podem resolver para modelos com outros níveis.
    efforts: id === "claude-sonnet-5-5" ? efforts : defaultEffort,
  }));
  const codexModels = [
    { id: "gpt-6.2-sol", efforts },
    { id: "gpt-6.2-astra", efforts },
  ];
  const router = Router();
  router.get("/api/engines", async (_req, res) => {
    const installed = await hasCodexOnPath(getPath());
    const body: EnginesResponse = {
      engines: [
        { id: "claude", name: "Claude", status: "available", models: claudeModels },
        { id: "codex", name: "Codex", status: installed ? "installed" : "not_installed", models: codexModels },
      ],
    };
    res.set("Cache-Control", "no-store").json(body);
  });
  return router;
}
