import { windowMessages } from "./messages";

type Language = keyof typeof windowMessages;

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
export function missingWebPage(webDist: string, packaged: boolean, language: Language = "pt"): string {
  const text = windowMessages[language];
  const advice = packaged ? text.missingWebPackaged : text.missingWebDev;
  const html = `<!doctype html><html lang="${text.htmlLang}"><head><meta charset="utf-8"><title>Tino</title><style>
body{margin:0;padding:48px;background:${BG};color:${TEXT};font:15px/1.6 system-ui,"Segoe UI",sans-serif}
h1{margin:0 0 12px;font-size:22px;font-weight:600}
p{margin:0 0 8px}
.secondary{color:${TEXT_SECONDARY};font-size:13px}
code{color:${ACCENT};font-family:Consolas,monospace}
</style></head><body><main><h1>${text.missingWebTitle}</h1><p>${advice}</p>
<p class="secondary">${text.missingWebFolder} <code>${escapeHtml(webDist)}</code></p></main></body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}
