import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { z } from "zod";

const origin = "https://cloud.langfuse.com";
const pathSchema = z.string().refine(isAbsolute);
const projectIdSchema = z.string().trim().regex(/^[\w-]{1,100}$/);
const envSchema = z.object({
  LANGFUSE_PUBLIC_KEY: z.string().trim().min(1),
  LANGFUSE_SECRET_KEY: z.string().trim().min(1),
  LANGFUSE_SYNTHETIC_PROJECT_ID: projectIdSchema,
  LOCALAPPDATA: pathSchema.optional(),
});
const projectsSchema = z.object({ data: z.tuple([z.object({ id: projectIdSchema })]) });

export function langfuseProject(env: NodeJS.ProcessEnv, transport: typeof fetch) {
  const parsed = envSchema.safeParse(env);
  if (env["CI"] !== undefined || !parsed.success) return null;

  const { LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, LANGFUSE_SYNTHETIC_PROJECT_ID: id } = parsed.data;
  const authorization = "Basic " + Buffer.from(LANGFUSE_PUBLIC_KEY + ":" + LANGFUSE_SECRET_KEY).toString("base64");
  const file = join(parsed.data.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "Tino", "telemetry", "langfuse.sqlite");

  const request = (path: string, init: RequestInit) => transport(origin + path, {
    ...init,
    headers: { ...init.headers, authorization },
    signal: AbortSignal.timeout(2_000),
    redirect: "error",
  });
  return {
    id, origin, file, request,
    async verify() {
      const response = await request("/api/public/projects", { method: "GET" });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error("Falha ao verificar o projeto do Langfuse (HTTP " + response.status + ").");
      }
      const result = projectsSchema.safeParse(await response.json());
      if (!result.success || result.data.data[0].id !== id) {
        throw new Error("As chaves não pertencem ao projeto fictício configurado no Langfuse.");
      }
    },
  };
}
