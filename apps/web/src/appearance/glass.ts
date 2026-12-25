import { useCallback } from "react";
import { drawLanterns } from "./lanterns.ts";

/*
 * O vidro é desenhado uma vez, no mesmo canvas da imagem de fundo, atrás de cada peça. Como o fundo é parado, isso dá
 * o mesmo resultado de um `backdrop-filter`, sem custo ao rolar a tela. Enquanto não há desenho (imagem carregando,
 * navegador sem canvas), a peça fica com a cor sólida do CSS dela.
 */

/** Medidas em px do CSS. `band`: largura da borda que entorta a imagem; `depth`: quanto entorta; `extra`: tinta a mais. */
const looks = {
  side: { band: 20, depth: 50, blur: 13, extra: 0.04 },
  panel: { band: 18, depth: 44, blur: 34, extra: 0.03 },
  card: { band: 24, depth: 60, blur: 13, extra: 0 },
  tile: { band: 16, depth: 36, blur: 13, extra: 0 },
};
type Look = (typeof looks)[keyof typeof looks];

const tints = { dark: [17, 14, 14], light: [252, 249, 246] } as const;
const saturation = 1.45;
/** O fundo desfocado é guardado reduzido (1 ponto = 6 px), com folga em volta para o desfoque não escurecer a borda. */
const cell = 6;
/** A borda entorta uma imagem já um pouco desfocada: detalhe fino, entortado, viraria manchas repetidas. */
const edgeBlur = 5;
const margin = 12;

type Scene = {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  image: HTMLImageElement;
  light: boolean;
  /** Sem transparência: o usuário pediu isso ao sistema. */
  solid: boolean;
  lanterns: boolean[];
  source: CanvasRenderingContext2D;
  blurred: Map<number, CanvasRenderingContext2D>;
  ratio: number;
};

let scene: Scene | null = null;
const pieces = new Map<HTMLElement, { look: Look; drawn: DOMRect | null }>();
let observer: ResizeObserver | null = null;

/** Quanta tinta a peça precisa para o texto ficar legível sobre o pior trecho atrás dela. `luminances` vai de 0 a 255. */
export function tintAlpha(luminances: number[], light: boolean, extra: number) {
  const sorted = luminances.toSorted((a, b) => a - b);
  const worst = sorted[Math.floor((sorted.length - 1) * (light ? 0.02 : 0.98))]!;
  // Clareza alvo atrás do texto: no máximo 60 em Noite, no mínimo 208 em Dia; com o fundo já assim, fica o mínimo de tinta.
  const needed = light ? (208 - Math.min(worst, 207)) / (250 - Math.min(worst, 207)) : (Math.max(worst, 61) - 60) / (Math.max(worst, 61) - 14);
  return Math.min(0.94, Math.max(light ? 0.5 : 0.28, needed) + extra);
}

/** Distância até a borda de um retângulo arredondado e a direção dela, para um ponto dentro da peça. */
export function edgeAt(x: number, y: number, width: number, height: number, radius: number) {
  const fromX = x - width / 2;
  const fromY = y - height / 2;
  const dx = Math.abs(fromX) - width / 2 + radius;
  const dy = Math.abs(fromY) - height / 2 + radius;
  const signX = Math.sign(fromX);
  const signY = Math.sign(fromY);
  if (dx > 0 && dy > 0) {
    const length = Math.hypot(dx, dy);
    return { distance: radius - length, normalX: (signX * dx) / length, normalY: (signY * dy) / length };
  }
  return dx > dy ? { distance: radius - dx, normalX: signX, normalY: 0 } : { distance: radius - dy, normalX: 0, normalY: signY };
}

function createContext(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context) context.imageSmoothingQuality = "high";
  return context;
}

/** Mostra a imagem no canvas, cobrindo a janela, com o vidro das peças por cima. */
export function showScene(next: Omit<Scene, "context" | "source" | "blurred" | "ratio">) {
  const context = next.canvas.getContext("2d");
  const source = createContext(1, 1);
  if (!context || !source) return;
  scene = { ...next, context, source, blurred: new Map(), ratio: 1 };
  document.documentElement.dataset.backdrop = "";
  redraw();
}

export function hideScene() {
  if (!scene) return;
  scene = null;
  delete document.documentElement.dataset.backdrop;
  for (const [element, piece] of pieces) {
    element.style.background = "";
    piece.drawn = null;
  }
}

/** Refaz tudo: na troca de imagem, de tema ou do tamanho da janela. `ratio`: pontos do canvas por px do CSS. */
export function redraw(ratio = Math.min(2, window.devicePixelRatio || 1)) {
  if (!scene) return;
  const width = Math.round(window.innerWidth * ratio);
  const height = Math.round(window.innerHeight * ratio);
  const source = createContext(width, height);
  if (!source) return;
  const { image, canvas } = scene;
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  source.translate((width - image.naturalWidth * scale) / 2, (height - image.naturalHeight * scale) / 2);
  source.scale(scale, scale);
  source.drawImage(image, 0, 0);
  drawLanterns(source, scene.lanterns, scene.light);
  source.resetTransform();
  Object.assign(scene, { source, ratio, blurred: new Map() });
  canvas.width = width;
  canvas.height = height;
  scene.context.drawImage(source.canvas, 0, 0);
  for (const piece of pieces.values()) piece.drawn = null;
  paintPieces();
}

/** O fundo inteiro desfocado e com cor mais viva, feito uma vez por intensidade. */
function blurredScene(current: Scene, blur: number) {
  const ready = current.blurred.get(blur);
  if (ready) return ready;
  const { canvas } = current.source;
  const width = Math.ceil(canvas.width / current.ratio / cell);
  const height = Math.ceil(canvas.height / current.ratio / cell);
  const small = createContext(width + 2 * margin, height + 2 * margin)!;
  // A mesma imagem esticada preenche a folga; por cima vai a imagem no lugar certo.
  small.drawImage(canvas, 0, 0, small.canvas.width, small.canvas.height);
  small.drawImage(canvas, margin, margin, width, height);
  const result = createContext(small.canvas.width, small.canvas.height)!;
  result.filter = `blur(${blur / cell}px) saturate(${saturation})`;
  result.drawImage(small.canvas, 0, 0);
  result.filter = "none";
  current.blurred.set(blur, result);
  return result;
}

/** Desenha as peças que mudaram de lugar ou de tamanho desde o último desenho. */
function paintPieces() {
  if (!scene) return;
  const current = scene;
  const changed = [...pieces].flatMap(([element, piece]) => {
    // Escondida, ou marcada no CSS com `--glass: off` porque se move ou cobre o conteúdo na janela estreita: fica sólida.
    const visible = element.offsetWidth > 0 && getComputedStyle(element).getPropertyValue("--glass") !== "off";
    const rect = visible ? element.getBoundingClientRect() : null;
    const { drawn } = piece;
    const same = rect && drawn ? rect.x === drawn.x && rect.y === drawn.y && rect.width === drawn.width && rect.height === drawn.height : rect === drawn;
    return same ? [] : [{ element, piece, rect }];
  });
  for (const { piece } of changed) erase(piece.drawn);
  for (const { element, piece, rect } of changed) {
    piece.drawn = rect;
    element.style.background = rect ? "none" : "";
    if (rect) paintGlass(current, rect, parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, piece.look);
  }
}

function erase(rect: DOMRect | null) {
  if (!scene || !rect) return;
  const [x, y, width, height] = [rect.x, rect.y, rect.width, rect.height].map((value) => Math.round(value * scene!.ratio)) as [number, number, number, number];
  scene.context.drawImage(scene.source.canvas, x - 1, y - 1, width + 2, height + 2, x - 1, y - 1, width + 2, height + 2);
}

function paintGlass(current: Scene, rect: DOMRect, cssRadius: number, look: Look) {
  const { ratio, light, context } = current;
  const left = Math.round(rect.x * ratio);
  const top = Math.round(rect.y * ratio);
  const width = Math.round(rect.width * ratio);
  const height = Math.round(rect.height * ratio);
  const tile = createContext(width, height);
  if (!tile || width < 1 || height < 1) return;
  const blurred = blurredScene(current, look.blur);
  const area = [margin + rect.x / cell, margin + rect.y / cell, rect.width / cell, rect.height / cell] as const;
  tile.drawImage(blurredScene(current, edgeBlur).canvas, ...area, 0, 0, width, height);
  const edge = tile.getImageData(0, 0, width, height).data;
  tile.drawImage(blurred.canvas, ...area, 0, 0, width, height);

  const behind = blurred.getImageData(...(area.map(Math.round) as [number, number, number, number])).data;
  const luminances: number[] = [];
  for (let i = 0; i < behind.length; i += 4) luminances.push(0.21 * behind[i]! + 0.72 * behind[i + 1]! + 0.07 * behind[i + 2]!);
  const alpha = current.solid ? 1 : tintAlpha(luminances, light, look.extra);
  const tint = tints[light ? "light" : "dark"];
  tile.fillStyle = `rgba(${tint.join(",")},${alpha})`;
  tile.fillRect(0, 0, width, height);

  const out = tile.getImageData(0, 0, width, height);
  const band = look.band * ratio;
  const radius = cssRadius * ratio;
  const reach = Math.ceil(Math.max(band, radius));
  const strength = light ? { rim: [1, 0.35, 0.2, 0.8], glow: 0.28, floor: 0.25 } : { rim: [0.62, 0.1, 0.04, 0.34], glow: 0.05, floor: 0.045 };
  const [r1, r2, r3, r4] = strength.rim as [number, number, number, number];
  for (let y = 0; y < height; y++) {
    const wholeRow = y < reach || y >= height - reach;
    for (let x = 0; x < width; x++) {
      if (!wholeRow && x === reach && width > 2 * reach) x = width - reach;
      const { distance, normalX, normalY } = edgeAt(x + 0.5, y + 0.5, width, height, radius);
      if (distance <= -1 || distance >= band) continue;
      const near = Math.min(1, 1 - distance / band);
      // Perfil de uma gota: quase plano no meio, bem inclinado na beirada.
      const bend = ((1 - Math.sqrt(1 - near * near)) * look.depth * ratio) / 2;
      const sx = Math.min(width - 1, Math.max(0, Math.round(x - normalX * bend)));
      const sy = Math.min(height - 1, Math.max(0, Math.round(y - normalY * bend)));
      const from = (sy * width + sx) * 4;
      const lens = Math.min(1, Math.max(0, near * 1.5 - 0.12));
      // Filete de luz na borda, mais forte nos cantos de cima à esquerda e de baixo à direita.
      const along = (x / width + y / height) / 2;
      const rim = along < 0.28 ? r1 + ((r2 - r1) * along) / 0.28 : along < 0.55 ? r2 + ((r3 - r2) * (along - 0.28)) / 0.27 : r3 + ((r4 - r3) * (along - 0.55)) / 0.45;
      const onRim = rim * Math.min(1, Math.max(0, 1.2 * ratio - distance + 0.5));
      const glow = strength.glow * Math.exp(-((distance / (7 * ratio)) ** 2)) + strength.floor * Math.max(0, 1 - (height - y) / (16 * ratio)) ** 2;
      const white = onRim + (1 - onRim) * glow;
      const to = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const glass = out.data[to + channel]! * (1 - lens) + (edge[from + channel]! * (1 - alpha) + tint[channel]! * alpha) * lens;
        out.data[to + channel] = glass + (255 - glass) * white;
      }
    }
  }
  tile.putImageData(out, 0, 0);
  context.save();
  context.beginPath();
  context.roundRect(left, top, width, height, radius);
  context.clip();
  context.drawImage(tile.canvas, left, top);
  context.restore();
}

function addPiece(element: HTMLElement, look: Look) {
  observer ??= new ResizeObserver(paintPieces);
  pieces.set(element, { look, drawn: null });
  observer.observe(element);
  // Um aviso no topo empurra a peça sem mudar o tamanho dela, mas muda o do pai. Ele pode ter outras peças: não sai da lista.
  if (element.parentElement) observer.observe(element.parentElement);
  paintPieces();
  return () => {
    observer?.unobserve(element);
    erase(pieces.get(element)?.drawn ?? null);
    pieces.delete(element);
    element.style.background = "";
  };
}

/** Liga um elemento ao vidro. O raio vem do CSS dele; com `null`, ele continua como está. */
export function useGlass(look: keyof typeof looks | null) {
  return useCallback((element: HTMLElement | null) => (element && look ? addPiece(element, looks[look]) : undefined), [look]);
}
