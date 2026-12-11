/**
 * Leva até a seção da aula: suave, ou direto quando o sistema pede menos movimento (prefers-reduced-motion).
 * O foco vai junto, para o próximo Tab seguir dali e o leitor de tela ler a seção, e não voltar ao índice.
 */
export function scrollToAnchor(anchor: string) {
  const target = document.getElementById(anchor);
  if (!target) return;
  const reduce = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
}
