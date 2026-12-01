import { mermaidSourceSchema } from "@tino/core/conversation/rich-block.schema.ts";
import { useEffect, useId, useState } from "react";
import { RichCard } from "./RichCard.tsx";
import { SvgImage } from "./SvgBlock.tsx";
import styles from "./rich.module.css";

let loading: Promise<typeof import("mermaid").default> | undefined;

function loadMermaid() {
  loading ??= import("mermaid").then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      htmlLabels: false,
      flowchart: { htmlLabels: false },
      theme: "base",
      fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
      themeVariables: {
        darkMode: true,
        background: "#131417",
        primaryColor: "#1b1d2e",
        primaryTextColor: "#f7f8f8",
        primaryBorderColor: "#5e6ad2",
        lineColor: "#8a8f98",
        secondaryColor: "#1c1d21",
        tertiaryColor: "#0f1011",
        textColor: "#d0d2d6",
      },
    });
    return mermaid;
  });
  return loading;
}

type Drawing = { status: "loading" } | { status: "ready"; svg: string } | { status: "error" };

export function MermaidBlock({ source }: { source: string }) {
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const parsed = mermaidSourceSchema.safeParse(source);
  const [drawing, setDrawing] = useState<Drawing>(parsed.success ? { status: "loading" } : { status: "error" });

  useEffect(() => {
    if (!parsed.success) return;
    let cancelled = false;
    loadMermaid()
      .then((mermaid) => mermaid.render(id, parsed.data))
      .then(({ svg }) => {
        if (!cancelled) setDrawing({ status: "ready", svg });
      })
      .catch(() => {
        // no erro de sintaxe o mermaid deixa no <body> o contêiner temporário d<id> com a mensagem dele
        document.getElementById(`d${id}`)?.remove();
        if (!cancelled) setDrawing({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [id, parsed.success, parsed.data]);

  return (
    <RichCard title="Diagrama" icon="board" copyText={source}>
      {drawing.status === "ready" ? (
        <SvgImage svg={drawing.svg} alt="Diagrama" />
      ) : drawing.status === "loading" ? (
        <p className={styles.waiting}>Desenhando diagrama…</p>
      ) : (
        <>
          <p className={styles.warning}>Não foi possível desenhar o diagrama</p>
          <pre className={styles.code}>{source}</pre>
        </>
      )}
    </RichCard>
  );
}
