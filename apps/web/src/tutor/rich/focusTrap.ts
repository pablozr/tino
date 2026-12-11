import type { KeyboardEvent } from "react";

const focusable = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/**
 * Para onde o Tab vai num diálogo modal: da última parada volta à primeira, e o Shift+Tab da primeira vai à última.
 * `null`: o navegador segue sozinho, porque o próximo destino ainda está dentro do diálogo.
 */
export function trapTarget<T>(stops: readonly T[], active: T | null, shift: boolean): T | null {
  if (stops.length === 0) return null;
  const first = stops[0]!;
  const last = stops[stops.length - 1]!;
  const at = active === null ? -1 : stops.indexOf(active);
  if (at === -1) return shift ? last : first;
  if (shift && active === first) return last;
  if (!shift && active === last) return first;
  return null;
}

/** keydown do `<dialog>`: o Tab não sai para o corpo da página nem para a barra do navegador. */
export function trapTab(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
  const stops = [...event.currentTarget.querySelectorAll<HTMLElement>(focusable)].filter((element) => element.getClientRects().length > 0);
  const target = trapTarget(stops, document.activeElement as HTMLElement | null, event.shiftKey);
  if (target === null) return;
  event.preventDefault();
  target.focus();
}
