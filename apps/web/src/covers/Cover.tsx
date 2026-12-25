import { type CSSProperties, useId, useMemo } from "react";
import styles from "./Cover.module.css";
import { coverDesign, titleSize } from "./cover-design.ts";
import { COVER } from "./motifs.ts";

/**
 * O estudo como livro encadernado em tecido, com a estampa prensada em folha metálica. Decorativo: o título do estudo
 * sempre está em texto ao lado. `mini` é a versão da lateral: só o tecido e um detalhe ampliado da estampa.
 */
export function Cover({ id, title, mini = false, ribbon = false, className }: {
  id: string;
  title: string;
  mini?: boolean;
  /** A fita marca o estudo em andamento. */
  ribbon?: boolean;
  className?: string | undefined;
}) {
  const foil = `${useId().replace(/[^\w-]/g, "")}-foil`;
  const { cloth, layout, stamp } = useMemo(() => coverDesign(id, title), [id, title]);
  const colors = { "--cloth": cloth.cloth, "--foil": cloth.foil } as CSSProperties;
  return (
    <span aria-hidden="true" data-cover={layout} className={[styles.book, mini ? styles.mini : "", className].filter(Boolean).join(" ")} style={colors}>
      {ribbon ? <span className={styles.ribbon} /> : null}
      <span className={styles.pages} />
      <span className={styles.front}>
        <svg viewBox={mini ? "18 46 100 140" : `0 0 ${COVER.width} ${COVER.height}`} preserveAspectRatio="xMidYMid slice" className={styles.art} focusable="false">
          <defs>
            <linearGradient id={foil} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="200" y2="280">
              <stop offset="0" stopColor={cloth.foil} />
              <stop offset="0.38" stopColor={cloth.foil} stopOpacity="0.78" />
              <stop offset="0.52" stopColor={cloth.foil} />
              <stop offset="1" stopColor={cloth.foil} stopOpacity="0.72" />
            </linearGradient>
          </defs>
          <path d={stamp.line} fill="none" stroke={`url(#${foil})`} strokeWidth={stamp.weight} strokeLinecap="round" strokeLinejoin="round" />
          <path d={stamp.fill} fill={`url(#${foil})`} />
          <path d={stamp.accent} fill={cloth.accent} />
        </svg>
        {mini ? null : (
          <span className={`${styles.label} ${styles[layout]}`}>
            <span className={styles.title} style={{ fontSize: `${titleSize(title, layout)}cqw` }}>{title}</span>
          </span>
        )}
      </span>
    </span>
  );
}
