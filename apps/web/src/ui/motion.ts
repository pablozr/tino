/** Leva até a seção da aula: suave, ou direto quando o sistema pede menos movimento (prefers-reduced-motion). */
export function scrollToAnchor(anchor: string) {
  const reduce = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  document.getElementById(anchor)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
}
