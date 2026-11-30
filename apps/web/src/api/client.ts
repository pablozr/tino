export function apiBase() {
  return location.port === "47821" ? "" : "http://127.0.0.1:47821";
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) throw new Error(`${response.url}: HTTP ${response.status}`);
  const text = await response.text();
  return (text === "" ? undefined : JSON.parse(text)) as T;
}

export async function getJson<T>(path: string): Promise<T> {
  return readJson<T>(await fetch(`${apiBase()}${path}`));
}

export async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${apiBase()}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return readJson<T>(response);
}
