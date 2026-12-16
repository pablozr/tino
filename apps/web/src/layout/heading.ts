import { useEffect, type RefObject } from "react";

// Título da tela: o nome da janela muda com a tela e, depois de uma troca de tela, o foco vai
// para o h1 da tela nova (o Narrador lê onde a pessoa chegou). Na primeira abertura não move o foco.
let pending = false;

if (typeof window !== "undefined") {
  // Registrado ao importar, antes do useRoute: o pedido existe quando a tela nova monta
  window.addEventListener("hashchange", () => {
    pending = true;
  });
  // Qualquer ação da pessoa encerra o pedido: o foco não é mais puxado depois disso
  const settle = () => {
    pending = false;
  };
  window.addEventListener("keydown", settle, true);
  window.addEventListener("pointerdown", settle, true);
}

export function documentTitle(title: string): string {
  return title === "" ? "Tino" : `${title} · Tino`;
}

/** Onde está o foco agora, visto da tela. */
type ActiveFocus = "none" | "heading" | "outside" | "inside";

/** Depois de trocar de tela, o h1 pega o foco, a não ser que um campo da tela já tenha pegado (ex.: composer com autoFocus). */
export function shouldTakeFocus(pending: boolean, active: ActiveFocus): boolean {
  return pending && active !== "inside";
}

function activeFocus(main: Element | null): ActiveFocus {
  const active = document.activeElement;
  if (!active || active === document.body) return "none";
  if (active.tagName === "H1") return "heading";
  return main?.contains(active) ? "inside" : "outside";
}

/** "Tentar de novo" some ao ser usado: o foco vai para o h1 da tela e, se a tela for trocada quando carregar, para o h1 novo. */
export function focusScreenHeading() {
  pending = true;
  document.querySelector<HTMLElement>("main h1")?.focus();
}

export function useScreenHeading(title: string, ref: RefObject<HTMLHeadingElement | null>) {
  useEffect(() => {
    document.title = documentTitle(title);
  }, [title]);

  useEffect(() => {
    const heading = ref.current;
    if (heading && shouldTakeFocus(pending, activeFocus(heading.closest("main")))) heading.focus();
  }, [ref]);
}
