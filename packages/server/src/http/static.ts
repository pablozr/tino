import express from "express";

const CSP = "default-src 'self'; connect-src 'self'; img-src 'self' data: https:; style-src 'self'; font-src 'self'";

/** Serve a interface compilada, sem arquivos ocultos. */
export function serveWeb(dir: string): express.Router {
  const router = express.Router();
  router.use((_req, res, next) => {
    res.setHeader("content-security-policy", CSP);
    next();
  });
  router.use(express.static(dir, { index: "index.html", dotfiles: "deny" }));
  return router;
}
