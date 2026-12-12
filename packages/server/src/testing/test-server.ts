import { createServer, request } from "node:http";
import type { IncomingHttpHeaders, Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { Express } from "express";

/** Sobe o app numa porta livre de 127.0.0.1; `build` recebe a porta porque a guarda confere o Host. */
export async function startTestServer(build: (port: number) => Express): Promise<{ port: number; server: Server; close(): Promise<void> }> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  server.on("request", build(port));
  return {
    port,
    server,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

/** Pedido com `node:http`, para poder trocar Host e Origin (o `fetch` não deixa). */
export function send(
  port: number,
  options: {
    method?: string;
    path: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
    onConnect?: () => void;
  },
): Promise<{ status: number; headers: IncomingHttpHeaders; text: string; json: unknown }> {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port, method: options.method ?? "GET", path: options.path, headers: options.headers, signal: options.signal },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("error", reject);
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let json: unknown = null;
          try {
            json = JSON.parse(text);
          } catch {
            // corpo que não é JSON (estático, SSE): só o texto vale
          }
          resolve({ status: res.statusCode ?? 0, headers: res.headers, text, json });
        });
      },
    );
    const onConnect = options.onConnect;
    if (onConnect) {
      req.on("socket", (socket) => {
        if (socket.connecting) socket.once("connect", onConnect);
        else if (!socket.destroyed) onConnect();
      });
    }
    req.on("error", reject);
    req.end(options.body);
  });
}
