import type { EnginesResponse, ModelConfig } from "@tino/core";
import { Router } from "express";
import { createCodexStatusReader } from "../config/codex-login-status.ts";

export function engineRoutes(models: ModelConfig, getPath = () => process.env.PATH): Router {
  // A rota oferece um subconjunto estável de níveis para o seletor.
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
  const readCodexStatus = createCodexStatusReader(getPath);
  const router = Router();
  router.get("/api/engines", async (_req, res) => {
    const { installed, loginStatus } = await readCodexStatus();
    const body: EnginesResponse = {
      engines: [
        { id: "claude", name: "Claude", status: "available", models: claudeModels },
        { id: "codex", name: "Codex", status: installed ? "installed" : "not_installed", loginStatus, models: codexModels },
      ],
    };
    res.set("Cache-Control", "no-store").json(body);
  });
  return router;
}
