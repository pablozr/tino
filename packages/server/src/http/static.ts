import express from "express";

// Sem `https:` em img-src: uma imagem externa num texto escrito pelo modelo seria um canal de saída de dados.
const CSP =
  "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";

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
