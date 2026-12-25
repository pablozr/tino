import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useToday } from "../today/useToday.ts";
import styles from "./Backdrop.module.css";
import { backdropUrl, useBackdrop } from "./backdrop.ts";
import { hideScene, redraw, showScene } from "./glass.ts";
import { lanternStates } from "./lanterns.ts";
import { currentTheme, subscribeTheme } from "./theme.ts";

function useMedia(query: string) {
  return useSyncExternalStore(
    (listener) => {
      const media = globalThis.matchMedia?.(query);
      media?.addEventListener("change", listener);
      return () => media?.removeEventListener("change", listener);
    },
    () => globalThis.matchMedia?.(query).matches ?? false,
  );
}

/** A imagem atrás do app. Na serra, as lanternas na água são as aulas do estudo atual: acesas, as concluídas. */
export function Backdrop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const picked = useBackdrop();
  const theme = useSyncExternalStore(subscribeTheme, currentTheme);
  const highContrast = useMedia("(forced-colors: active)");
  const solid = useMedia("(prefers-reduced-transparency: reduce)");
  const course = useToday().today.data?.andamento.course;
  const url = highContrast ? null : backdropUrl(picked, theme);
  const lanterns = picked.choice === "serra" && course ? lanternStates(course.done, course.total) : [];
  const lanternKey = lanterns.map(Number).join("");

  useEffect(() => {
    if (!url) {
      setImage(null);
      return;
    }
    const next = new Image();
    next.onload = () => setImage(next);
    // Uma imagem que não abre não pode deixar a anterior na tela.
    next.onerror = () => setImage(null);
    next.src = url;
    return () => {
      next.onload = null;
      next.onerror = null;
    };
  }, [url]);

  useEffect(() => {
    if (!image || !canvas.current) return hideScene();
    showScene({ canvas: canvas.current, image, light: theme === "light", solid, lanterns: [...lanternKey].map((lit) => lit === "1") });
  }, [image, theme, solid, lanternKey]);

  useEffect(() => {
    let settled: ReturnType<typeof setTimeout>;
    // O desenho nítido leva mais de 100 ms em Full HD: enquanto a janela muda de tamanho, vai um rascunho leve.
    const onResize = () => {
      redraw(0.5);
      clearTimeout(settled);
      settled = setTimeout(redraw, 150);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      clearTimeout(settled);
      hideScene();
    };
  }, []);

  return <canvas ref={canvas} className={styles.backdrop} hidden={!image} aria-hidden="true" />;
}
