import { useState } from "react";

const key = "tino.study.chat";

function savedOpen() {
  try {
    return localStorage.getItem(key) !== "closed";
  } catch {
    return true;
  }
}

/** Conversa aberta ou recolhida, lembrada entre estudos. `force` abre agora sem mudar a preferência guardada. */
export function useChatOpen(force: boolean) {
  const [open, setOpen] = useState(() => force || savedOpen());
  function change(next: boolean) {
    setOpen(next);
    try {
      localStorage.setItem(key, next ? "open" : "closed");
    } catch {
      // Sem armazenamento, a escolha vale só nesta tela.
    }
  }
  return [open, change] as const;
}
