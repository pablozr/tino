import type { z } from "zod";

export function apiBase() {
  return location.port === "47821" ? "" : "http://127.0.0.1:47821";
}

function checkOk(response: Response): void {
  if (!response.ok) throw new Error(`${response.url}: HTTP ${response.status}`);
}

export async function getJson<S extends z.ZodType>(path: string, schema: S): Promise<z.output<S>> {
  const response = await fetch(`${apiBase()}${path}`);
  checkOk(response);
  return schema.parse(await response.json());
}

/** Para POSTs que respondem 204, sem corpo. */
export async function postJson(path: string, body: unknown): Promise<void> {
  checkOk(
    await fetch(`${apiBase()}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}
