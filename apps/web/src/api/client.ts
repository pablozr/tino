import { z } from "zod";
import { serverConfigSchema } from "@tino/core/api/server-config.schema.ts";

const portSchema = z.coerce.number().pipe(serverConfigSchema.shape.port);

/** Porta passada pela casca (`?port=`), senão a padrão no `app:` e no Vite, senão a própria origem. */
export function apiBase() {
  const port = portSchema.safeParse(new URLSearchParams(location.search).get("port"));
  if (port.success) return `http://127.0.0.1:${port.data}`;
  return location.protocol === "app:" || location.port === "5173" ? "http://127.0.0.1:47821" : "";
}

/** A porta que `apiBase()` usa, para mensagens; `null` quando o web é servido pelo próprio servidor sem porta explícita. */
export function serverPort(): number | null {
  const port = portSchema.safeParse(new URLSearchParams(location.search).get("port"));
  if (port.success) return port.data;
  if (location.protocol === "app:" || location.port === "5173") return 47821;
  return location.port ? Number(location.port) : null;
}

/** O desktop abre a página com `?server=port-busy` quando a porta tem outro programa, mesmo um que responde (outro Tino com outro cofre). */
export function serverPortBusy(): boolean {
  return new URLSearchParams(location.search).get("server") === "port-busy";
}

function checkOk(response: Response): void {
  if (!response.ok) throw new Error(`${response.url}: HTTP ${response.status}`);
}

export async function getJson<S extends z.ZodType>(path: string, schema: S): Promise<z.output<S>> {
  const response = await fetch(`${apiBase()}${path}`);
  checkOk(response);
  return schema.parse(await response.json());
}

async function post(path: string, body: unknown): Promise<Response> {
  const response = await fetch(`${apiBase()}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  checkOk(response);
  return response;
}

/** Para POSTs que respondem 204, sem corpo. */
export async function postJson(path: string, body: unknown): Promise<void> {
  await post(path, body);
}

export async function postForJson<S extends z.ZodType>(path: string, body: unknown, schema: S): Promise<z.output<S>> {
  return schema.parse(await (await post(path, body)).json());
}
