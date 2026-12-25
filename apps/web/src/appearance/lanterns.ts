const maxLanterns = 7;
const scene = { width: 2560, height: 1600 };

/** Uma lanterna por aula do estudo (até 7), acesa quando a aula termina. Em estudo maior, na mesma proporção. */
export function lanternStates(done: number, total: number): boolean[] {
  const count = Math.min(total, maxLanterns);
  const lit = total <= maxLanterns ? done : Math.max(done > 0 ? 1 : 0, Math.floor((done / total) * count));
  return Array.from({ length: count }, (_, index) => index < lit);
}

/** A margem do lago na serra: a altura da água em cada ponto da largura (os dois em fração da imagem). */
function waterLine(x: number) {
  return 0.7065 + 0.036 * (Math.abs(x - 0.56) / 0.5) ** 2.3;
}

/** Desenha as lanternas sobre a serra; o contexto já está nas coordenadas da imagem (2560 × 1600). */
export function drawLanterns(context: CanvasRenderingContext2D, states: boolean[], light: boolean) {
  const step = Math.min(0.046, 0.184 / Math.max(1, states.length - 1));
  states.forEach((lit, index) => {
    const x = (0.655 + index * step) * scene.width;
    const water = waterLine(x / scene.width) * scene.height + 3;
    const y = water - 20 - (index % 2) * 4;
    context.strokeStyle = light ? "#3A302B" : "#0B0E16";
    context.lineWidth = 2.2;
    context.beginPath();
    context.moveTo(x, water + 2);
    context.lineTo(x, y);
    context.stroke();
    if (lit) drawGlow(context, x, y, light ? 0.5 : 1);
    context.fillStyle = lit ? "#FFE0A6" : light ? "#8A7C74" : "#4A4F60";
    context.beginPath();
    context.ellipse(x, y, 5, 7, 0, 0, 7);
    context.fill();
    if (lit) drawReflection(context, x, water + 8, light ? 0.5 : 1);
  });
}

function drawGlow(context: CanvasRenderingContext2D, x: number, y: number, strength: number) {
  const radius = 88;
  const alpha = 0.85 * strength;
  const glow = context.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, `rgba(255, 176, 92, ${alpha})`);
  glow.addColorStop(0.18, `rgba(245, 130, 55, ${alpha * 0.36})`);
  glow.addColorStop(0.5, `rgba(200, 85, 30, ${alpha * 0.09})`);
  glow.addColorStop(1, "rgba(160, 60, 20, 0)");
  context.globalCompositeOperation = "lighter";
  context.fillStyle = glow;
  context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  context.globalCompositeOperation = "source-over";
}

function drawReflection(context: CanvasRenderingContext2D, x: number, top: number, strength: number) {
  context.strokeStyle = "#FFB265";
  context.lineCap = "round";
  for (let line = 0; line < 16; line++) {
    // Seno no lugar de sorteio: o reflexo é irregular, mas igual a cada desenho.
    const half = 5.5 + 3.5 * Math.sin(line * 2.4 + x);
    const shift = 3 * Math.sin(line * 1.7 + x * 2);
    context.globalAlpha = (0.62 - line * 0.036) * strength;
    context.beginPath();
    context.moveTo(x + shift - half, top + line * 6.5);
    context.lineTo(x + shift + half, top + line * 6.5);
    context.stroke();
  }
  context.globalAlpha = 1;
}
