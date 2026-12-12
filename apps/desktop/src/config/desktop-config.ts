import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";

const DEFAULT_PORT = 47821;
const smokeDirError = "--packaged-smoke exige o app empacotado e uma pasta tempor\u00e1ria absoluta.";

const desktopConfigSchema = z.object({
  port: z.coerce.number().int().min(1).max(65535),
  // Só a página do Vite local pode substituir o app://tino em desenvolvimento.
  webUrl: z
    .url()
    .refine((value) => ["localhost", "127.0.0.1"].includes(new URL(value).hostname) && new URL(value).protocol === "http:")
    .nullable(),
  hidden: z.boolean(),
  dataDir: z.string().min(1).transform((path) => resolve(path)),
  smokeDir: z.string({ error: smokeDirError }).refine(isAbsolute, smokeDirError).optional(),
});

/**
 * `argv` é o `process.argv`: executável, opções do Electron (`--inspect=…`), caminho do app e, depois dele,
 * as opções do servidor. `--hidden` é só da casca e não segue para o servidor.
 * No app instalado (`packaged`) não há caminho do app no argv, e `TINO_WEB_URL` é ignorada: ela é só de desenvolvimento.
 */
export function loadDesktopConfig(argv: string[], env: Record<string, string | undefined>, packaged: boolean) {
  const appIndex = packaged ? 0 : argv.findIndex((arg, index) => index > 0 && !arg.startsWith("-"));
  const appArgs = appIndex === -1 ? [] : argv.slice(appIndex + 1);
  const serverArgs = appArgs.filter((arg) => arg !== "--hidden");
  const { values } = parseArgs({ args: serverArgs, options: {
    port: { type: "string" }, "packaged-smoke": { type: "string" }, "data-dir": { type: "string" },
  }, strict: false });
  const parsed = desktopConfigSchema
    .refine(({ smokeDir }) => packaged || smokeDir === undefined, { path: ["smokeDir"], message: smokeDirError })
    .safeParse({
      port: values.port ?? env.TINO_PORT ?? DEFAULT_PORT,
      webUrl: packaged ? null : (env.TINO_WEB_URL ?? null),
      hidden: appArgs.includes("--hidden"),
      dataDir: values["data-dir"] ?? env.TINO_DATA_DIR ?? join(homedir(), "Documents", "Tino"),
      smokeDir: values["packaged-smoke"],
    });
  if (!parsed.success) return { ok: false as const, message: z.prettifyError(parsed.error) };
  const { smokeDir, ...config } = parsed.data;
  if (smokeDir !== undefined) {
    return { ok: true as const, value: {
      ...config,
      dataDir: join(smokeDir, "vault"),
      hidden: true,
      smokeDir,
      serverArgs: [
        "--port", String(config.port), "--tutor", "fake",
        "--data-dir", join(smokeDir, "vault"),
        "--engine-preference-dir", join(smokeDir, "preferences"),
        "--log-dir", join(smokeDir, "run-logs"),
        "--index-file", join(smokeDir, "index.sqlite"),
      ],
    } };
  }
  // Com a página do Vite, o servidor precisa liberar a origem dele.
  if (config.webUrl !== null) serverArgs.push("--dev-origins");
  return { ok: true as const, value: { ...config, serverArgs } };
}
