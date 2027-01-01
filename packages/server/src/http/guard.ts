import type { LanguagePreference } from "@tino/core";
import type { RequestHandler } from "express";
import { serverMessagesFor } from "../messages.ts";
import { HttpError } from "./http-error.ts";

/** Barra DNS rebinding (Host) e outros sites (Origin); só responde CORS a quem está na lista. */
export function createRequestGuard(options: { port: number; devOrigins: boolean; language?: LanguagePreference }): RequestHandler {
  const { port, devOrigins } = options;
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  const origins = new Set([
    "app://tino",
    `http://127.0.0.1:${port}`,
    `http://localhost:${port}`,
  ]);
  if (devOrigins) {
    origins.add("http://localhost:5173");
    origins.add("http://127.0.0.1:5173");
  }

  return async (req, res, next) => {
    const t = await serverMessagesFor(options.language);
    if (!hosts.has(req.headers.host ?? "")) throw new HttpError(403, "forbidden", t.forbiddenHost);
    const origin = req.headers.origin;
    if (origin !== undefined) {
      if (!origins.has(origin)) throw new HttpError(403, "forbidden", t.forbiddenOrigin);
      res.setHeader("access-control-allow-origin", origin);
      res.setHeader("vary", "origin");
    } else {
      // `<img>` ou `<script>` de outro site não mandam Origin, mas o navegador marca a requisição.
      const site = req.headers["sec-fetch-site"];
      if (site !== undefined && site !== "same-origin" && site !== "none") throw new HttpError(403, "forbidden", t.forbiddenOrigin);
    }
    if (req.method === "OPTIONS") {
      res.setHeader("access-control-allow-methods", "GET, POST, PUT");
      res.setHeader("access-control-allow-headers", "content-type");
      res.status(204).end();
      return;
    }
    next();
  };
}
