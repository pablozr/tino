/**
 * Leva até a seção da aula: suave, ou direto quando o sistema pede menos movimento (prefers-reduced-motion).
 * O foco vai junto, para o próximo Tab seguir dali e o leitor de tela ler a seção, e não voltar ao índice.
 * Com `block: "nearest"`, a página só anda o necessário: serve para o que aparece logo abaixo do que foi clicado.
 */
export function scrollToAnchor(anchor: string, block?: ScrollLogicalPosition) {
  const target = document.getElementById(anchor);
  if (!target) return;
  const reduce = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", ...(block ? { block } : {}) });
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
}
