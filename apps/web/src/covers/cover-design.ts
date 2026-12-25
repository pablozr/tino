import { motifs, type Stamp } from "./motifs.ts";

/** Tecidos com a cor da folha prensada e a da segunda passada. `cover-design.test.ts` garante título legível em todos. */
export const cloths = [
  { cloth: "#5a1d29", foil: "#e9bd8f", accent: "#e2694a" },
  { cloth: "#1c3b31", foil: "#dcb871", accent: "#f3e6c4" },
  { cloth: "#1b2947", foil: "#e0ab79", accent: "#f4e2c8" },
  { cloth: "#9f4124", foil: "#fbe3c3", accent: "#2f130b" },
  { cloth: "#d09a3a", foil: "#3b1c0f", accent: "#fff2d2" },
  { cloth: "#10424b", foil: "#f1cda8", accent: "#ec7f5c" },
  { cloth: "#dccfb8", foil: "#7f2e1e", accent: "#24333f" },
  { cloth: "#40244c", foil: "#e8bba6", accent: "#f0a35e" },
  { cloth: "#2a2522", foil: "#e0925f", accent: "#f6e6d3" },
  { cloth: "#8f4a4a", foil: "#fdeadb", accent: "#3d141b" },
  { cloth: "#4d522b", foil: "#f1e3ad", accent: "#e79a4b" },
  { cloth: "#305a75", foil: "#f8ecd6", accent: "#f2b272" },
] as const;

// Prefixos sem acento, casados no começo de cada palavra do título (pt e en).
const subjects: [RegExp, keyof typeof motifs][] = [
  [/\b(ingles|english|espanhol|spanish|frances|french|alemao|german|italian|japon|japanese|idioma|language|escrit|writing|redac|gramat|literat|comunic)/, "quotes"],
  [/\b(rede|network|sistemas? distrib|distributed|cloud|nuvem|kubern|devops|banco de dados|databas|sql|api)/, "network"],
  [/\b(biolog|botan|saude|health|medic|nutri|cozinh|culinar|cook|jardin|garden|ecolog|quimic|chem)/, "leaves"],
  [/\b(music|som|sound|violao|guitar|piano|audio|ocean|surf|natac)/, "waves"],
  [/\b(astro|espac|space|fisic|physic|cosmo|cienc|science)/, "orbits"],
  [/\b(histor|filosof|philosoph|direito|law|arquitet|architec|politic|sociolog|teolog|roma)/, "arches"],
  [/\b(program|codig|code|coding|algorit|algorithm|python|javascript|typescript|java|rust|react|web|software|git)/, "weave"],
  [/\b(arte?s?\b|desenh|design|draw|pint|paint|econom|financ|negoc|business|market|produt|foto|photo)/, "sunrise"],
  [/\b(dados|data|estatist|statist|geograf|geograph|machine learning|aprendizado de maquina|geolog|clima)/, "ridges"],
  [/\b(matemat|math|algebra|calculo|calculus|geometr|logic|engenh|engineer|xadrez|chess)/, "cubes"],
];

// Assunto não reconhecido fica com uma estampa abstrata: planetas numa capa de marcenaria diriam outra coisa.
const abstract = ["weave", "waves", "cubes", "arches", "leaves", "sunrise"] as const;

/** Onde fica o título e a área livre dele, em centésimos da largura da capa. */
const layouts = {
  plate: { width: 53, height: 56 },
  band: { width: 76, height: 48 },
  foot: { width: 76, height: 44 },
} as const;
const layoutNames = ["plate", "band", "foot"] as const;

/** O maior corpo em que o título cabe sem partir palavra, em centésimos da largura da capa. */
export function titleSize(title: string, layout: keyof typeof layouts): number {
  const { width, height } = layouts[layout];
  const words = title.split(/\s+/);
  for (let size = 14; size > 5; size -= 0.5) {
    const fits = Math.floor(width / (size * 0.56));
    let lines = 1;
    let used = 0;
    for (const word of words) {
      if (used > 0 && used + 1 + word.length > fits) {
        lines += 1;
        used = 0;
      }
      used += (used > 0 ? 1 : 0) + word.length;
    }
    if (words.every((word) => word.length <= fits) && lines * size * 1.1 <= height) return size;
  }
  return 5;
}

function hash(text: string): number {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ (char.codePointAt(0) ?? 0), 16777619);
  value ^= value >>> 15;
  value = Math.imul(value, 2246822519);
  return (value ^ (value >>> 13)) >>> 0;
}

function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A capa de um estudo: a mesma para sempre, tirada do id; o assunto do título escolhe a estampa quando dá para reconhecer. */
export function coverDesign(id: string, title: string) {
  const seed = hash(id);
  const plain = title.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const motif = subjects.find(([pattern]) => pattern.test(plain))?.[1] ?? abstract[(seed >>> 8) % abstract.length] ?? "weave";
  // O sol nasce no pé da capa e os astros giram no alto: cada um pede o título do lado vazio.
  const layout = motif === "sunrise" ? "band" : motif === "orbits" ? "foot" : (layoutNames[(seed >>> 16) % layoutNames.length] ?? "plate");
  const stamp: Stamp = motifs[motif](randomFrom(seed));
  return { motif, layout, stamp, cloth: cloths[seed % cloths.length] ?? cloths[0] };
}
