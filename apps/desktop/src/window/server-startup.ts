import type { SERVER_STATES } from "../server/server-supervisor";

const retryUrl = "app://tino/retry-server";

/** Antes do primeiro /health confirmado, não entregue a interface a quem estiver na porta. */
export function serverStartup(port: number, pageUrl: string, retry: () => void) {
  let opened = false;
  let canRetry = false;

  function page(state: (typeof SERVER_STATES)[number]): string | null {
    if (opened || state === "stopped") return null;
    canRetry = state === "port-busy" || state === "crashed";
    if (state === "ready" || state === "reused") {
      opened = true;
      return pageUrl;
    }
    const advice = state === "port-busy"
      ? `A porta ${port} está ocupada. Feche o programa que está usando essa porta e tente de novo.`
      : "Tente de novo. Se o problema continuar, feche o Tino pelo ícone perto do relógio e abra o aplicativo novamente.";
    const content = canRetry
      ? `<h1>O Tino não conseguiu iniciar o servidor local</h1><p>${advice}</p>
<form action="${retryUrl}"><button type="submit">Tentar de novo</button></form>`
      : "<h1>Abrindo o Tino…</h1>";
    const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Tino</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action app://tino">
<style>
body{margin:0;display:grid;min-height:100vh;place-items:center;background:#0E0C0B;color:#EDE7DF;font:16px/1.6 system-ui}
body::before{content:"";position:fixed;top:0;left:env(titlebar-area-x,0px);width:env(titlebar-area-width,0px);height:env(titlebar-area-height,0px);-webkit-app-region:drag}
main{max-width:32rem;padding:32px}h1{font-size:23px;line-height:1.3}p{color:#CEC3B6}
button{background:#D4895A;color:#0E0C0B;padding:10px 18px;border:0;border-radius:8px;font:inherit;font-weight:600;cursor:pointer}
button:focus-visible{outline:2px solid #EDE7DF;outline-offset:4px}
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
