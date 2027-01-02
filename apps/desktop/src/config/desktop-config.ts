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
  const stripped = withoutShellOptions(appArgs);
  if (!stripped.ok) return { ok: false as const, message: stripped.message };
  const serverArgs = stripped.args.filter((arg) => arg !== "--hidden");
  const { values } = parseArgs({ args: serverArgs, options: {
    port: { type: "string" }, "packaged-smoke": { type: "string" }, "data-dir": { type: "string" },
    "engine-preference-dir": { type: "string" },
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
      userDataDir: join(smokeDir, "electron"),
      dataDir: join(smokeDir, "vault"),
      hidden: true,
      smokeDir,
      languageFile: join(smokeDir, "preferences", "language.json"),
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
  // O servidor e a janela leem a mesma preferência local de idioma (card 340).
  const localData = join(env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "Tino");
  const flagPreferenceDir = values["engine-preference-dir"];
  const preferenceDir = typeof flagPreferenceDir === "string" ? flagPreferenceDir : env.TINO_ENGINE_PREFERENCE_DIR ?? localData;
  return { ok: true as const, value: { ...config, userDataDir: stripped.userDataDir, serverArgs, languageFile: join(resolve(process.cwd(), preferenceDir), "language.json") } };
}

/**
 * Isola o perfil de teste. O Electron só obedece à forma com `=`; com espaço ele abriria o perfil real, então a casca
 * aplica o caminho nas duas. O servidor recusa argumento desconhecido e não recebe a opção.
 */
const userDataOption = "--user-data-dir";

const missingUserDataDir = "Falta o caminho de --user-data-dir.";
const emptyUserDataDir = "O caminho de --user-data-dir não pode ser vazio.";

type StrippedArgs = { ok: true; args: string[]; userDataDir?: string } | { ok: false; message: string };

function withoutShellOptions(args: string[]): StrippedArgs {
  const kept: string[] = [];
  let userDataDir: string | undefined;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;
    const [name, ...value] = arg.split("=");
    if (name !== userDataOption) {
      kept.push(arg);
      continue;
    }
    // `--user-data-dir=` (vazio) e `--user-data-dir` sem o caminho são recusados: consumir a próxima
    // opção esconderia um argumento do servidor.
    if (value.length > 0) {
      if (value.join("=") === "") return { ok: false, message: emptyUserDataDir };
      userDataDir = resolve(value.join("="));
      continue;
    }
    const path = args[index + 1];
    if (path === undefined || path.startsWith("-")) return { ok: false, message: missingUserDataDir };
    if (path === "") return { ok: false, message: emptyUserDataDir };
    userDataDir = resolve(path);
    index += 1;
  }
  return { ok: true, args: kept, userDataDir };
}
