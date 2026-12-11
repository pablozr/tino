import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Icon } from "../ui/Icon.tsx";
import styles from "./Sidebar.module.css";

/**
 * Barra lateral que recolhe em janela estreita (zoom 200% na janela mínima).
 * Com espaço, o botão some pelo CSS e a lista fica sempre à vista; sem espaço,
 * o botão Menu abre a lista por cima do conteúdo, ao lado do botão.
 * Fecha ao escolher um link, com Esc (o foco volta ao botão), ao clicar fora
 * ou quando o foco sai dela, para nunca cobrir o que tem foco.
 */
export function CollapsibleNav({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const navId = useId();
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
        // Enter num botão ou link da barra é dela: não chega aos atalhos da tela (o Enter do Hoje abriria a sessão).
        if (event.key === "Enter") {
          event.stopPropagation();
          return;
        }
        if (event.key !== "Escape" || !open) return;
        // Um menu aberto dentro da lista (arquivar estudo) fecha primeiro, com o próprio Esc.
        if (event.currentTarget.querySelector(`nav [aria-expanded="true"]`)) return;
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
        <span className="sr-only">Menu</span>
      </button>
      <nav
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
