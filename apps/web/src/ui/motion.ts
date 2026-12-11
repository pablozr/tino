/** Verdadeiro quando o sistema pede menos movimento (prefers-reduced-motion: reduce). Sem matchMedia, falso. */
export function prefersReducedMotion(): boolean {
  return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/** Rolagem suave só quando o sistema não pede menos movimento; senão, pula direto. */
export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? "auto" : "smooth";
}

/** Leva até a seção da aula respeitando o movimento reduzido. */
export function scrollToAnchor(anchor: string) {
  document.getElementById(anchor)?.scrollIntoView({ behavior: scrollBehavior() });
}
