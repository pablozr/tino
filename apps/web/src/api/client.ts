import { z } from "zod";
import { apiErrorBodySchema } from "@tino/core/api/response.schema.ts";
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

/** Resposta fora de 2xx: guarda o status e o código do erro da API, quando o corpo vem no formato esperado. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, code: string | null, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** A frase do servidor para o aluno (texto longo demais, arquivo preso, disco cheio…); `null` quando ele não sabe o motivo ou nem respondeu. */
export function serverReason(error: unknown): string | null {
  return error instanceof ApiError && error.code !== null && error.code !== "internal" ? error.message : null;
}

export async function checkOk(response: Response): Promise<void> {
  if (response.ok) return;
  const fallback = `${response.url}: HTTP ${response.status}`;
  const parsed = apiErrorBodySchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new ApiError(response.status, null, fallback);
  throw new ApiError(response.status, parsed.data.error.code, parsed.data.error.message || fallback);
}

/** Acima da leitura mais lenta do servidor (a procura de versão nova das CLIs, até 20 s). */
const READ_LIMIT_MS = 30_000;

/** Leitura sem resposta vira `TimeoutError`, e a tela troca o "Abrindo…" pelo erro com "Tentar de novo". */
export async function getJson<S extends z.ZodType>(path: string, schema: S): Promise<z.output<S>> {
  const response = await fetch(`${apiBase()}${path}`, { signal: AbortSignal.timeout(READ_LIMIT_MS) });
  await checkOk(response);
  return schema.parse(await response.json());
}

async function send(method: "POST" | "PUT", path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const response = await fetch(`${apiBase()}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
  await checkOk(response);
  return response;
}

/** Para POSTs que respondem 204, sem corpo. `signal` só deixa de esperar a resposta: o servidor segue até um pedido de parar. */
export async function postJson(path: string, body: unknown, signal?: AbortSignal): Promise<void> {
  await send("POST", path, body, signal);
}

/** Para PUTs que respondem 204, sem corpo. */
export async function putJson(path: string, body: unknown): Promise<void> {
  await send("PUT", path, body);
}

export async function postForJson<S extends z.ZodType>(path: string, body: unknown, schema: S): Promise<z.output<S>> {
  return schema.parse(await (await send("POST", path, body)).json());
}
