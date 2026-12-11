import express from "express";
import { createErrorHandler } from "./error-handler.ts";
import { createRequestGuard } from "./guard.ts";
import { HttpError } from "./http-error.ts";
import { serveWeb } from "./static.ts";

/** Ordem: guarda, JSON, rotas, estáticos, 404, tratador de erro. */
export function createApp(options: { port: number; devOrigins: boolean; routers: express.Router[]; webDist: string | null; log: (message: string) => void; mcpRouter?: express.Router }): express.Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("etag", false);
  // O MCP tem sua própria guarda: só aceita clientes locais nativos e com credencial.
  if (options.mcpRouter) app.use(options.mcpRouter);
  app.use(createRequestGuard({ port: options.port, devOrigins: options.devOrigins }));
  app.use("/api", (req, _res, next) => {
    if (req.method === "POST" && !req.is("application/json")) throw new HttpError(415, "unsupported_media_type", "Envie application/json.");
    next();
  });
  app.use("/api", express.json({ limit: "64kb", type: "application/json", strict: true }));
  for (const router of options.routers) app.use(router);
  if (options.webDist !== null) app.use(serveWeb(options.webDist));
  app.use((req, _res, next) => next(new HttpError(404, "not_found", `Rota não encontrada: ${req.method} ${req.path}`)));
  app.use(createErrorHandler(options.log));
  return app;
}
