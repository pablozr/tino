import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useGlass } from "../appearance/glass.ts";
import { useMessages } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { layoutMessages } from "./messages.ts";
import styles from "./Sidebar.module.css";

/**
 * Barra lateral que recolhe em janela estreita (zoom 200% na janela mínima).
 * Com espaço, o botão some pelo CSS e a lista fica sempre à vista; sem espaço,
 * o botão Menu abre a lista por cima do conteúdo, ao lado do botão.
 * Fecha ao escolher um link, com Esc (o foco volta ao botão), ao clicar fora
 * ou quando o foco sai dela, para nunca cobrir o que tem foco.
 */
export function CollapsibleNav({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const text = useMessages(layoutMessages).nav;
  const [open, setOpen] = useState(false);
  const navId = useId();
  const glass = useGlass("side");
  const shellRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!shellRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  return (
    <div
      ref={shellRef}
      className={styles.shell}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        setOpen(false);
        toggleRef.current?.focus();
      }}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (open && next && !event.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={toggleRef}
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={navId}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name={open ? "close" : "menu"} />
        <span className="sr-only">{text.menu}</span>
      </button>
      <nav
        ref={glass}
        id={navId}
        aria-label={label}
        className={className}
        data-open={open}
        onClick={(event) => {
          if ((event.target as Element).closest("a")) setOpen(false);
        }}
      >
        {children}
      </nav>
    </div>
  );
}
