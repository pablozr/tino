/** Cores de `apps/web/src/tokens.css`: o fundo da janela é escuro, então o texto padrão (preto) some. */
const BG = "#0E0C0B";
const TEXT = "#EDE7DF";
const TEXT_SECONDARY = "#9A8E81";
const ACCENT = "#D4895A";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/**
 * Página mostrada quando falta o `index.html` do web. Em desenvolvimento, diz o comando que gera o web;
 * empacotado, a instalação está incompleta e o comando não serve. Nos dois casos mostra a pasta procurada.
 */
export function missingWebPage(webDist: string, packaged: boolean): string {
  const advice = packaged
    ? "A instalação do Tino está incompleta. Instale de novo."
    : `Rode <code>npm run build -w @tino/web</code> e abra de novo.`;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Tino</title><style>
body{margin:0;padding:48px;background:${BG};color:${TEXT};font:15px/1.6 system-ui,"Segoe UI",sans-serif}
h1{margin:0 0 12px;font-size:22px;font-weight:600}
p{margin:0 0 8px}
.secondary{color:${TEXT_SECONDARY};font-size:13px}
code{color:${ACCENT};font-family:Consolas,monospace}
</style></head><body><main><h1>O Tino não encontrou a interface</h1><p>${advice}</p>
<p class="secondary">Pasta procurada: <code>${escapeHtml(webDist)}</code></p></main></body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}
