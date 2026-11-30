import { parseArgs } from "node:util";
import { z } from "zod";

const DEFAULT_PORT = 47821;

const desktopConfigSchema = z.object({
  port: z.coerce.number().int().min(1).max(65535),
  // Só a página do Vite local pode substituir o app://tino em desenvolvimento.
  webUrl: z
    .url()
    .refine((value) => ["localhost", "127.0.0.1"].includes(new URL(value).hostname) && new URL(value).protocol === "http:")
    .nullable(),
  hidden: z.boolean(),
});

/** Os argumentos depois do caminho do app seguem para o servidor, menos `--hidden`, que é só da casca. */
export function loadDesktopConfig(argv: string[], env: Record<string, string | undefined>) {
  const serverArgs = argv.filter((arg) => arg !== "--hidden");
  const { values } = parseArgs({ args: serverArgs, options: { port: { type: "string" } }, strict: false });
  const parsed = desktopConfigSchema.safeParse({
    port: values.port ?? env.TINO_PORT ?? DEFAULT_PORT,
    webUrl: env.TINO_WEB_URL ?? null,
    hidden: argv.includes("--hidden"),
  });
  if (!parsed.success) return { ok: false as const, message: z.prettifyError(parsed.error) };
  return { ok: true as const, value: { ...parsed.data, serverArgs } };
}
