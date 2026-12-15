import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { resolveModels } from "@tino/agent";
import { issueFromZod, serverConfigSchema } from "@tino/core";
import type { Result, ServerConfig } from "@tino/core";

const DEFAULT_PORT = 47821;

/** Identifica o cofre sem expor o caminho: nome do arquivo de índice e campo `vaultHash` do /health. */
export function vaultHash(dataDir: string): string {
  return createHash("sha256").update(dataDir).digest("hex").slice(0, 12);
}

/** Prioridade: flag, depois variável `TINO_*`, depois o padrão. Caminhos relativos valem a partir de `cwd`. */
export function loadConfig(argv: string[], env: Record<string, string | undefined>, cwd = process.cwd()): Result<ServerConfig> {
  let flags;
  try {
    flags = parseArgs({
      args: argv,
      options: {
        port: { type: "string" },
        "data-dir": { type: "string" },
        "web-dist": { type: "string" },
        tutor: { type: "string" },
        parent: { type: "string" },
        "log-dir": { type: "string" },
        "index-file": { type: "string" },
        "engine-preference-dir": { type: "string" },
        "rebuild-index": { type: "boolean" },
        "dev-origins": { type: "boolean", default: false },
        "mcp-http": { type: "boolean", default: false },
        "mcp-http-writes": { type: "boolean", default: false },
        "mcp-desktop": { type: "boolean", default: false },
        "model-session": { type: "string" },
        "model-chat": { type: "string" },
        "model-author": { type: "string" },
      },
      strict: true,
    }).values;
  } catch (error) {
    return { ok: false, error: { message: error instanceof Error ? error.message : String(error) } };
  }
  if (flags["mcp-desktop"] && !flags["mcp-http"]) {
    return { ok: false, error: { message: "--mcp-desktop requer --mcp-http." } };
  }

  const models = resolveModels({
    env,
    overrides: {
      ...(flags["model-session"] ? { session: flags["model-session"] } : {}),
      ...(flags["model-chat"] ? { chat: flags["model-chat"] } : {}),
      ...(flags["model-author"] ? { author: flags["model-author"] } : {}),
    },
  });
  if (!models.ok) return { ok: false, error: { message: `Modelo inválido: ${models.error.message}` } };

  const localData = join(env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "Tino");
  const dataDir = resolve(cwd, flags["data-dir"] ?? env.TINO_DATA_DIR ?? join(homedir(), "Documents", "Tino"));
  const webDist = flags["web-dist"];
  const preferenceDir = flags["engine-preference-dir"] ?? env.TINO_ENGINE_PREFERENCE_DIR ?? localData;

  const parsed = serverConfigSchema.safeParse({
    port: Number(flags.port ?? env.TINO_PORT ?? DEFAULT_PORT),
    dataDir,
    webDist: webDist === undefined ? null : resolve(cwd, webDist),
    tutor: flags.tutor ?? "claude",
    parent: flags.parent ?? "none",
    enginePicker: env.VITE_TINO_ENGINE_PICKER === "1",
    enginePreferenceFile: resolve(cwd, preferenceDir, "engine-preference.json"),
    languageChoice: env.TINO_LANGUAGE_CHOICE === "1",
    languageFile: resolve(cwd, preferenceDir, "language.json"),
    logDir: resolve(cwd, flags["log-dir"] ?? env.TINO_LOG_DIR ?? join(localData, "logs")),
    indexFile: resolve(cwd, flags["index-file"] ?? env.TINO_INDEX_FILE ?? join(localData, "index", `vault-${vaultHash(dataDir)}.sqlite`)),
    rebuildIndex: flags["rebuild-index"] ?? false,
    devOrigins: flags["dev-origins"],
    mcpHttp: flags["mcp-http"],
    mcpHttpWrites: flags["mcp-http-writes"],
    mcpDesktop: flags["mcp-desktop"],
    models: models.value,
  });
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: issueFromZod(parsed.error) };
}
