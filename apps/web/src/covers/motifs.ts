/** Área da capa em unidades do desenho (5:7). Os motivos sangram para fora dela e o SVG corta. */
export const COVER = { width: 200, height: 280 } as const;

/** Uma estampa: três caminhos, como três passadas de prensa. `line` e `fill` na folha principal, `accent` na segunda cor. */
export type Stamp = { line: string; fill: string; accent: string; weight: number };
type Random = () => number;

const n = (value: number) => String(Math.round(value * 10) / 10);
const at = (x: number, y: number) => `${n(x)} ${n(y)}`;
const dot = (x: number, y: number, r: number) => `M${at(x - r, y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0z`;
const polygon = (points: [number, number][]) => `M${points.map(([x, y]) => at(x, y)).join("L")}z`;
const polar = (cx: number, cy: number, r: number, angle: number): [number, number] => [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];

/** Malha triangular com caminhos ligados: redes, sistemas, dados. */
function network(random: Random): Stamp {
  const step = 25;
  const rise = step * 0.866;
  let line = "";
  let fill = "";
  let accent = "";
  const node = (row: number, col: number): [number, number] => [col * step + (row % 2 ? step / 2 : 0), row * rise - 2];
  for (let row = 0; row < 15; row++) {
    for (let col = -1; col < 10; col++) {
      const [x, y] = node(row, col);
      const shift = row % 2 ? 1 : 0;
      const links = [node(row, col + 1), node(row + 1, col + shift - 1), node(row + 1, col + shift)];
      const first = Math.floor(random() * 3);
      line += links.map((to, i) => (i === first || random() < 0.24 ? `M${at(x, y)}L${at(...to)}` : "")).join("");
      const size = random();
      if (size > 0.88) {
        accent += dot(x, y, 5.6);
        line += dot(x, y, 9);
      } else fill += dot(x, y, size > 0.6 ? 3.4 : 2);
    }
  }
  return { line, fill, accent, weight: 1.3 };
}

/** Ramos espelhados com folhas e frutos: vida, saúde, cozinha. */
function leaves(random: Random): Stamp {
  let line = "";
  let fill = "";
  let accent = "";
  const lean = 0.5 + random() * 0.25;
  for (let stem = 0; stem < 5; stem++) {
    const x = stem * 50;
    const flip = stem % 2 ? -1 : 1;
    const sway = (y: number) => x + Math.sin((y / 70) * Math.PI) * 7 * flip;
    line += `M${Array.from({ length: 31 }, (_, i) => at(sway(i * 10 - 10), i * 10 - 10)).join("L")}`;
    for (let i = 0; i < 14; i++) {
      const y = i * 23 + (stem % 2 ? 11 : 0) - 6;
      for (const side of [-1, 1]) {
        const root: [number, number] = [sway(y), y];
        const angle = side === 1 ? -lean : Math.PI + lean;
        const tip = polar(...root, 24, angle);
        const belly = polar(...root, 13, angle - 0.62);
        const back = polar(...root, 13, angle + 0.62);
        const leaf = `M${at(...root)}Q${at(...belly)} ${at(...tip)}Q${at(...back)} ${at(...root)}z`;
        if ((i + (side === 1 ? 1 : 0)) % 2) fill += leaf;
        else line += `${leaf}M${at(...root)}L${at(...polar(...root, 17, angle))}`;
      }
      if (i % 3 === stem % 3) accent += dot(sway(y + 11), y + 11, 3.4);
    }
  }
  return { line, fill, accent, weight: 1.2 };
}

/** Escamas de onda (seigaiha): som, mar, física. Cada arco vai só até onde a escama da frente começa. */
function waves(random: Random): Stamp {
  const R = 28;
  const rings = [28, 22.5, 17, 11.5];
  let line = "";
  let fill = "";
  let accent = "";
  const reach = (r: number) => {
    for (let a = 0; a < Math.PI; a += 0.02) {
      const x = r * Math.sin(a);
      const y = -r * Math.cos(a);
      if (Math.hypot(x - R, y - R / 2) < R || Math.hypot(x, y - R) < R) return a;
    }
    return Math.PI;
  };
  const reaches = rings.map(reach);
  for (let row = 0; row < 23; row++) {
    for (let col = -1; col < 5; col++) {
      const cx = col * R * 2 + (row % 2 ? R : 0) - 12;
      const cy = row * (R / 2) + 4;
      rings.forEach((r, i) => {
        const a = reaches[i] ?? 0;
        line += `M${at(cx - r * Math.sin(a), cy - r * Math.cos(a))}A${n(r)} ${n(r)} 0 0 1 ${at(cx + r * Math.sin(a), cy - r * Math.cos(a))}`;
      });
      const seed = random();
      if (seed > 0.82) accent += dot(cx, cy - 5.4, 4.2);
      else fill += dot(cx, cy - 5.4, 1.8);
    }
  }
  return { line, fill, accent, weight: 1.7 };
}

/** Órbitas e astros: ciência, espaço, física. */
function orbits(random: Random): Stamp {
  const cx = 100;
  const cy = 108;
  let line = "";
  let fill = "";
  let accent = dot(cx, cy, 15);
  for (let i = 0; i < 32; i++) {
    const angle = (i / 32) * Math.PI * 2;
    line += `M${at(...polar(cx, cy, 20, angle))}L${at(...polar(cx, cy, i % 2 ? 24 : 28, angle))}`;
  }
  for (let i = 0; i < 9; i++) {
    const r = 38 + i * 17;
    line += dot(cx, cy, r);
    const angle = random() * Math.PI * 2;
    const [x, y] = polar(cx, cy, r, angle);
    const size = 3 + random() * 4.5;
    if (i % 3 === 1) {
      accent += dot(x, y, size + 1);
      line += dot(x, y, size + 4);
    } else fill += dot(x, y, size);
    const [mx, my] = polar(cx, cy, r, angle + 2 + random() * 2);
    fill += dot(mx, my, 1.8);
  }
  for (let i = 0; i < 46; i++) fill += dot(random() * 200, random() * 280, 0.5 + random() * 0.6);
  return { line, fill, accent, weight: 1.1 };
}

/** Arcadas em camadas: história, filosofia, direito, arquitetura. */
function arches(random: Random): Stamp {
  let line = "";
  let fill = "";
  let accent = "";
  const width = 50;
  const height = 74;
  for (let row = 0; row < 5; row++) {
    for (let col = -1; col < 5; col++) {
      const cx = col * width + (row % 2 ? width : width / 2);
      const base = row * height + 42;
      for (let i = 0; i < 4; i++) {
        const r = 22 - i * 5;
        line += `M${at(cx - r, base)}V${n(base - 42)}A${r} ${r} 0 0 1 ${at(cx + r, base - 42)}V${n(base)}`;
      }
      line += `M${at(cx - 25, base)}H${n(cx + 25)}`;
      if (random() > 0.5) accent += dot(cx, base - 38, 3.6);
      else fill += `M${at(cx - 3.4, base)}V${n(base - 40)}A3.4 3.4 0 0 1 ${at(cx + 3.4, base - 40)}V${n(base)}z`;
    }
  }
  return { line, fill, accent, weight: 1.6 };
}

/** Fitas entrelaçadas (azulejos de Truchet): programação, algoritmos. */
function weave(random: Random): Stamp {
  const size = 40;
  let line = "";
  let fill = "";
  let accent = "";
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 5; col++) {
      const x = col * size;
      const y = row * size;
      const turned = random() > 0.5;
      for (const r of [12, 20, 28]) {
        line += turned
          ? `M${at(x + r, y)}A${r} ${r} 0 0 1 ${at(x, y + r)}M${at(x + size - r, y + size)}A${r} ${r} 0 0 1 ${at(x + size, y + size - r)}`
          : `M${at(x + size - r, y)}A${r} ${r} 0 0 0 ${at(x + size, y + r)}M${at(x + r, y + size)}A${r} ${r} 0 0 0 ${at(x, y + size - r)}`;
      }
      if ((row + col) % 2) accent += dot(x, y, 4.4);
      else fill += dot(x, y, 2.6);
    }
  }
  return { line, fill, accent, weight: 2.6 };
}

/** Sol nascente com raios cheios: arte, desenho, economia, projetos. */
function sunrise(random: Random): Stamp {
  const cx = 100;
  const cy = 196;
  const rays = 14 + Math.floor(random() * 3) * 2;
  let fill = "";
  let line = "";
  for (let i = 0; i < rays; i++) {
    const from = Math.PI + (i / rays) * Math.PI;
    const to = from + Math.PI / rays / 2;
    fill += polygon([polar(cx, cy, 62, from), polar(cx, cy, 330, from), polar(cx, cy, 330, to), polar(cx, cy, 62, to)]);
  }
  for (const r of [46, 51, 56]) line += `M${at(cx - r, cy)}A${r} ${r} 0 0 1 ${at(cx + r, cy)}`;
  for (let i = 0; i < 9; i++) line += `M${at(-5, cy + 4 + i * i * 1.15 + i * 2)}H205`;
  return { line, fill, accent: `M${at(cx - 40, cy)}A40 40 0 0 1 ${at(cx + 40, cy)}z`, weight: 1.7 };
}

/** Aspas de abrir e fechar: idiomas, escrita, comunicação. */
function quotes(random: Random): Stamp {
  let line = "";
  let fill = "";
  let accent = "";
  const mark = (x: number, y: number, flip: number) =>
    `M${at(x, y)}m${n(-7 * flip)} 0a7 7 0 1 1 ${n(12.6 * flip)} ${n(3.2 * flip)}c${n(-1.4 * flip)} ${n(7 * flip)} ${n(-6 * flip)} ${n(12 * flip)} ${n(-12 * flip)} ${n(13.6 * flip)}l${n(-1.6 * flip)} ${n(-3 * flip)}c${n(3.6 * flip)} ${n(-1.8 * flip)} ${n(5.6 * flip)} ${n(-4.4 * flip)} ${n(5.8 * flip)} ${n(-7.4 * flip)}a7 7 0 0 1 ${n(-4.8 * flip)} ${n(-6.4 * flip)}z`;
  for (let row = 0; row < 9; row++) {
    for (let col = -1; col < 5; col++) {
      const x = col * 50 + (row % 2 ? 25 : 0) + 25;
      const y = row * 34 + 6;
      const flip = (row + col) % 2 ? -1 : 1;
      const pair = mark(x - 9, y, flip) + mark(x + 9, y, flip);
      const pick = random();
      if (pick > 0.8) accent += pair;
      else if (pick > 0.38) fill += pair;
      else line += pair;
    }
  }
  return { line, fill, accent, weight: 1.3 };
}

/** Relevo de linhas: dados, estatística, geografia. A linha da frente esconde a de trás. */
function ridges(random: Random): Stamp {
  const peaks = Array.from({ length: 5 }, () => ({ x: 45 + random() * 110, row: 3 + random() * 17, high: 26 + random() * 30, wide: 9 + random() * 14 }));
  const front = Array.from({ length: 101 }, () => Infinity);
  let line = "";
  for (let row = 25; row >= 0; row--) {
    let open = false;
    for (let i = 0; i <= 100; i++) {
      const x = i * 2;
      const lift = peaks.reduce((sum, p) => sum + p.high * Math.exp(-(((x - p.x) / p.wide) ** 2) - ((row - p.row) / 3.4) ** 2), 0);
      const y = 14 + row * 11 - lift - Math.sin(x / 9 + row) * 0.7;
      const seen = y < (front[i] ?? Infinity) - 0.6;
      if (seen) line += `${open ? "L" : "M"}${at(x, y)}`;
      open = seen;
      front[i] = Math.min(front[i] ?? Infinity, y);
    }
  }
  return { line, fill: "", accent: dot(150 - random() * 100, 30, 13), weight: 1.5 };
}

/** Cubos isométricos: matemática, engenharia, lógica. */
function cubes(random: Random): Stamp {
  const s = 20;
  const w = s * 0.866;
  let line = "";
  let fill = "";
  let accent = "";
  for (let row = 0; row < 11; row++) {
    for (let col = -1; col < 7; col++) {
      const x = col * 2 * w + (row % 2 ? w : 0) - 4;
      const y = row * s * 1.5 - 8;
      const top = polygon([[x, y - s], [x + w, y - s / 2], [x, y], [x - w, y - s / 2]]);
      if (random() > 0.76) accent += top;
      else line += top;
      fill += polygon([[x - w, y - s / 2], [x, y], [x, y + s], [x - w, y + s / 2]]);
      for (let i = 1; i < 5; i++) {
        const dx = (w / 5) * i;
        line += `M${at(x + dx, y - (s / 10) * i)}V${n(y + s - (s / 10) * i)}`;
      }
    }
  }
  return { line, fill, accent, weight: 1.1 };
}

export const motifs = { network, leaves, waves, orbits, arches, weave, sunrise, quotes, ridges, cubes };
