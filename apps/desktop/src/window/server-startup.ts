import type { SERVER_STATES } from "../server/server-supervisor";
import { windowMessages } from "./messages";
import { pageColors } from "./page-colors";

type Language = keyof typeof windowMessages;

const retryUrl = "app://tino/retry-server";

/** Antes do primeiro /health confirmado, não entregue a interface a quem estiver na porta. */
export function serverStartup(
  port: number,
  pageUrl: string,
  retry: () => void,
  language: Language | (() => Language) = "pt",
) {
  let opened = false;
  let canRetry = false;

  function page(state: (typeof SERVER_STATES)[number]): string | null {
    if (opened || state === "stopped") return null;
    canRetry = state === "port-busy" || state === "crashed";
    if (state === "ready" || state === "reused") {
      opened = true;
      return pageUrl;
    }
    const text = windowMessages[typeof language === "function" ? language() : language];
    const advice = state === "port-busy" ? text.portBusy(port) : text.serverCrashed;
    const content = canRetry
      ? `<h1>${text.startupFailed}</h1><p>${advice}</p>
<form action="${retryUrl}"><button type="submit">${text.tryAgain}</button></form>`
      : `<h1>${text.opening}</h1>`;
    const html = `<!doctype html><html lang="${text.htmlLang}"><meta charset="utf-8"><title>Tino</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action app://tino">
<style>
${pageColors}
body{margin:0;display:grid;min-height:100vh;place-items:center;background:var(--bg);color:var(--text);font:16px/1.6 system-ui}
body::before{content:"";position:fixed;top:0;left:env(titlebar-area-x,0px);width:env(titlebar-area-width,0px);height:env(titlebar-area-height,0px);-webkit-app-region:drag}
main{max-width:32rem;padding:32px}h1{font-size:23px;line-height:1.3}p{color:var(--secondary)}
button{background:var(--accent);color:var(--on-accent);padding:10px 18px;border:0;border-radius:8px;font:inherit;font-weight:600;cursor:pointer}
button:focus-visible{outline:2px solid var(--text);outline-offset:4px}
</style><main>${content}</main></html>`;
    return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
  }

  function handleNavigation(url: string): boolean {
    // Um formulário GET vazio pode acrescentar "?".
    if (url !== retryUrl && url !== retryUrl + "?") return false;
    if (canRetry) {
      canRetry = false;
      retry();
    }
    return true;
  }

  return { page, handleNavigation, get opened() { return opened; } };
}
