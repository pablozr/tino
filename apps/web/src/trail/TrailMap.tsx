import type { Language, Trail, TrailNode, TrailNodeState, TrailUnit } from "@tino/core";
import { type ReactNode, useEffect, useRef } from "react";
import { useLanguage } from "../language/language.ts";
import { trailMessages } from "./messages.ts";
import { layoutTrail } from "./trail-layout.ts";
import styles from "./TrailMap.module.css";

const none = { fill: "none" } as const;
const stroked = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

const edgeStyle = {
  locked: { stroke: "var(--border-strong)", strokeDasharray: "1 10" },
  firm: { stroke: "var(--accent)", strokeWidth: 12 },
  open: { stroke: "var(--accent)", strokeWidth: 3 },
  muted: { stroke: "var(--border-strong)", strokeWidth: 3 },
} as const;

const solid = {
  firme: "var(--ok)",
  fragil: "var(--partial)",
  next: "var(--accent)",
} as const;

function Glyph({ state, next }: { state: TrailNodeState; next: boolean }) {
  if (next) return <path d="M-4-7.5L8 0-4 7.5z" style={{ fill: "var(--on-accent)", stroke: "var(--on-accent)", strokeWidth: 2, strokeLinejoin: "round" }} />;
  if (state === "firme") return <path d="M-7 0l4.5 4.5L8-6" style={{ ...stroked, stroke: "var(--on-accent)", strokeWidth: 3.2 }} />;
  if (state === "fragil") return <path d="M7 1A7 7 0 1 1 4.5-5.4M5-10v5h-5" style={{ ...stroked, stroke: "var(--on-accent)", strokeWidth: 2.8 }} />;
  if (state === "trancado") {
    return (
      <>
        <rect x={-6.5} y={-1.5} width={13} height={10} rx={2} style={{ fill: "var(--node-lock)" }} />
        <path d="M-4-1.5v-3a4 4 0 0 1 8 0v3" style={{ ...stroked, stroke: "var(--node-lock)", strokeWidth: 2.4 }} />
      </>
    );
  }
  return <path d="M0-5c-1.8-1.3-4.2-1.8-7.5-1.8v12c3.3 0 5.7.5 7.5 1.8 1.8-1.3 4.2-1.8 7.5-1.8v-12c-3.3 0-5.7.5-7.5 1.8zM0-5v12" style={{ ...stroked, stroke: "var(--accent)", strokeWidth: 2 }} />;
}

function Disc({ state, next }: { state: TrailNodeState; next: boolean }) {
  const kind = next ? "next" : state === "firme" || state === "fragil" ? state : null;
  const color = kind ? solid[kind] : null;
  return (
    <>
      {next ? <circle r={39} style={{ ...none, stroke: "var(--accent)", strokeOpacity: 0.28, strokeWidth: 6 }} /> : null}
      {/* Um respiro da cor da página separa o nó da fita que passa por trás. */}
      <circle r={32} style={{ fill: "var(--surface)" }} />
      {color ? (
        <circle className={styles.face} r={28} style={{ fill: color }} />
      ) : state === "trancado" ? (
        <circle className={styles.face} r={28} style={{ fill: "var(--surface-2)" }} />
      ) : (
        <circle className={styles.face} r={27} style={{ fill: "var(--surface-2)", stroke: "var(--accent)", strokeWidth: 2.5 }} />
      )}
      {state === "andamento" && !next ? (
        <circle r={34} style={{ ...none, stroke: "var(--accent)", strokeOpacity: 0.6, strokeWidth: 2.5 }} />
      ) : null}
      <Glyph state={state} next={next} />
      <circle className={styles.focusRing} r={focusRingRadius(state, next)} style={{ ...none, stroke: "var(--accent)", strokeWidth: 2 }} />
    </>
  );
}

// Keyboard focus ring, drawn 4px outside the outermost ring of the node.
function focusRingRadius(state: TrailNodeState, next: boolean): number {
  if (next) return 47;
  if (state === "andamento") return 40;
  return 33;
}

function Balloon({ label }: { label: string }) {
  return (
    <g transform="translate(0 -72)">
      <rect x={-40} y={-14} width={80} height={26} rx={8} style={{ fill: "var(--text)" }} />
      <path d="M-6 11L0 18 6 11z" style={{ fill: "var(--text)" }} />
      <text y={4} className={styles.balloon} style={{ fill: "var(--on-accent)" }}>
        {label}
      </text>
    </g>
  );
}

function inkFor(state: TrailNodeState, next: boolean): string {
  if (next) return "var(--text)";
  if (state === "fragil") return "var(--partial)";
  // --icon-tertiary daria 4,48:1 no painel, abaixo de 4,5:1 para texto; --text-secondary dá 5,6:1.
  if (state === "trancado") return "var(--text-secondary)";
  return "var(--text-body)";
}

export function TrailMap({
  trail,
  hrefFor,
  onLocked,
}: {
  trail: Trail;
  hrefFor: (node: TrailNode, unit: TrailUnit) => string | null;
  onLocked: (node: TrailNode) => void;
}) {
  const language = useLanguage();
  const text = trailMessages[language];
  const layout = layoutTrail(trail, language);
  const nextRef = useRef<SVGGElement>(null);
  useEffect(() => {
    nextRef.current?.scrollIntoView({ block: "center" });
  }, [trail.courseId]);
  return (
    <div className={styles.column}>
      <svg viewBox={`16 0 ${layout.width - 32} ${layout.height}`} className={styles.svg} role="group" aria-label={text.trailLabel(trail.title)}>
        <g style={{ ...none, strokeWidth: 4, strokeLinecap: "round" }}>
          {layout.edges.map((edge) => (
            <path key={edge.key} d={edge.d} style={edgeStyle[edge.kind]} />
          ))}
        </g>
        {layout.bands.map((band) => {
          // Cada unidade é um grupo com nome completo; a faixa desenhada (título encurtado) fica fora da leitura.
          return (
            <g key={band.lessonId} role="group" aria-label={text.unitLabel(band.index + 1, band.title, band.firmCount, band.total)}>
              <g aria-hidden="true">
                <title>{band.title}</title>
                {band.index > 0 ? <path d={`M16 ${band.y - 4}H344`} style={{ stroke: "var(--border)" }} /> : null}
                <text x={16} y={band.y + 20} className={styles.eyebrow}>
                  {text.unitEyebrow} {band.index + 1}
                </text>
                <text x={16} y={band.y + 43} className={styles.bandTitle}>
                  {band.shortTitle}
                </text>
                <text x={344} y={band.y + 20} className={band.tone === "firm" ? styles.bandDone : styles.bandCount}>
                  {text.firmOf(band.firmCount, band.total)}
                </text>
              </g>
              {layout.nodes.filter((item) => item.unit.lessonId === band.lessonId).map(renderNode)}
            </g>
          );
        })}
      </svg>
    </div>
  );

  function renderNode({ node, unit, x, y, isNext, label, lines, side }: (typeof layout.nodes)[number]) {
    const labelGap = isNext ? 54 : 46;
    const labelX = side === "right" ? labelGap : side === "left" ? -labelGap : 0;
    const labelY = side === "below" ? (isNext ? 55 : 50) : 5 - (lines.length - 1) * 8;
    const body: ReactNode = (
      <g ref={isNext ? nextRef : undefined}>
        <title>{label}</title>
        <Disc state={node.state} next={isNext} />
        {isNext ? <Balloon label={unit.written ? text.balloon : text.request} /> : null}
        <text y={labelY} className={side === "below" ? `${styles.label} ${styles.labelBelow}` : styles.label} style={{ textAnchor: side === "right" ? "start" : side === "left" ? "end" : "middle", fill: inkFor(node.state, isNext), fontWeight: isNext ? 600 : 400 }}>
          {lines.map((line, i) => (
            <tspan key={i} x={labelX} dy={i === 0 ? 0 : side === "below" ? 14 : 16}>
              {line}
            </tspan>
          ))}
        </text>
      </g>
    );
    if (node.state === "trancado") {
      return (
        <g
          key={node.id}
          transform={`translate(${x} ${y})`}
          role="button"
          tabIndex={0}
          aria-label={text.locked(node.label)}
          className={styles.locked}
          onClick={() => onLocked(node)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onLocked(node);
            }
          }}
        >
          {body}
        </g>
      );
    }
    const href = hrefFor(node, unit);
    if (href === null) return <g key={node.id} transform={`translate(${x} ${y})`}>{body}</g>;
    return (
      <a key={node.id} href={href} className={styles.link} aria-label={spokenLabel(node.label, node.state, isNext, language)}>
        <g transform={`translate(${x} ${y})`}>{body}</g>
      </a>
    );
  }
}

// O nome lido diz o estado que a cor e o ícone mostram, sempre depois de vírgula: o "·" do rótulo visível vira pausa estranha no Narrador.
export function spokenLabel(label: string, state: TrailNodeState, next: boolean, language: Language = "pt"): string {
  return trailMessages[language].spoken(label, state, next);
}
