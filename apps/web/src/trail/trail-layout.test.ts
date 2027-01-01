import type { Trail, TrailNode } from "@tino/core";
import { describe, expect, it } from "vitest";
import { fitLines, layoutTrail } from "./trail-layout.ts";

const node = (id: string, state: TrailNode["state"], requires: string[] = []): TrailNode => ({
  id,
  label: id,
  state,
  requires,
  lessonOnly: false,
});

const trail = (units: Trail["units"], next: Trail["next"] = null): Trail => ({
  courseId: "sd",
  title: "Sistemas distribuídos",
  mapped: "full",
  units,
  next,
});

const unit = (lessonId: string, nodes: TrailNode[]): Trail["units"][number] => ({ lessonId, title: lessonId, written: true, nodes });

const at = (layout: ReturnType<typeof layoutTrail>, id: string) => {
  const found = layout.nodes.find((n) => n.node.id === id);
  if (!found) throw new Error(id);
  return found;
};

describe("layoutTrail", () => {
  it("poe independentes na mesma linha e o dependente na linha seguinte", () => {
    const layout = layoutTrail(
      trail([unit("01", [node("a", "firme"), node("b", "firme"), node("c", "liberado", ["a", "b"])])]),
    );
    expect(at(layout, "a").y).toBe(at(layout, "b").y);
    expect([at(layout, "a").x, at(layout, "b").x]).toEqual([115, 245]);
    expect(at(layout, "c").y - at(layout, "a").y).toBe(162);
    expect(at(layout, "c").x).toBe(116);
    expect(at(layout, "a").y).toBe(14 + 56 + 58);
  });

  it("quebra mais de tres nos em linhas de tres", () => {
    const ids = ["a", "b", "c", "d"];
    const layout = layoutTrail(trail([unit("01", ids.map((id) => node(id, "liberado")))]));
    expect(layout.nodes.filter((n) => n.y === at(layout, "a").y)).toHaveLength(3);
    expect([at(layout, "a").x, at(layout, "b").x, at(layout, "c").x]).toEqual([80, 180, 280]);
    expect(at(layout, "d").y - at(layout, "a").y).toBe(162);
  });

  it("faz zigue-zague nos nos sozinhos", () => {
    const chain = [node("a", "firme"), node("b", "firme", ["a"]), node("c", "firme", ["b"]), node("d", "firme", ["c"]), node("e", "firme", ["d"])];
    const layout = layoutTrail(trail([unit("01", chain)]));
    expect(layout.nodes.map((n) => n.x)).toEqual([116, 244, 116, 244, 116]);
    expect(layout.nodes.map((n) => n.side)).toEqual(["right", "left", "right", "left", "right"]);
  });

  it("escolhe o tipo de cada aresta", () => {
    const layout = layoutTrail(
      trail(
        [
          unit("01", [
            node("a", "firme"),
            node("b", "fragil", ["a"]),
            node("c", "trancado", ["b"]),
            node("d", "liberado", ["b"]),
            node("e", "trancado", ["d"]),
            node("f", "fragil", ["d"]),
          ]),
        ],
        { lessonId: "01", nodeId: "d" },
      ),
    );
    const kinds = Object.fromEntries(layout.edges.map((e) => [e.key, e.kind]));
    expect(kinds["a>b"]).toBe("firm");
    expect(kinds["b>c"]).toBe("locked");
    expect(kinds["b>d"]).toBe("open");
    expect(kinds["d>e"]).toBe("locked");
    expect(kinds["d>f"]).toBe("muted");
  });

  it("nao desenha linha entre unidades nem que pule fileira", () => {
    const layout = layoutTrail(
      trail([
        unit("01", [node("a", "firme")]),
        unit("02", [node("b", "liberado", ["a"]), node("c", "liberado", ["b"]), node("d", "liberado", ["b", "c"])]),
      ]),
    );
    expect(layout.edges.map((e) => e.key)).toEqual(["b>c", "c>d"]);
    expect(at(layout, "b").y).toBeGreaterThan(at(layout, "a").y + 56);
  });

  it("da o tom da faixa e a contagem de firmes", () => {
    const layout = layoutTrail(
      trail(
        [
          unit("01", [node("a", "firme"), node("b", "firme")]),
          unit("02", [node("c", "liberado"), node("d", "trancado", ["c"])]),
          unit("03", [node("e", "trancado", ["c"])]),
        ],
        { lessonId: "02", nodeId: "c" },
      ),
    );
    expect(layout.bands.map((b) => b.tone)).toEqual(["firm", "next", "neutral"]);
    expect(layout.bands[0]).toMatchObject({ firmCount: 2, total: 2 });
    expect(layout.bands[1]).toMatchObject({ firmCount: 0, total: 2 });
  });

  it("cresce para caber o balao do proximo passo", () => {
    const units = [unit("01", [node("a", "liberado")])];
    const without = layoutTrail(trail(units));
    const withNext = layoutTrail(trail(units, { lessonId: "01", nodeId: "a" }));
    expect(withNext.height - without.height).toBe(48);
    expect(at(withNext, "a").isNext).toBe(true);
  });

  it("recomeca o zigue-zague a cada unidade", () => {
    const layout = layoutTrail(trail([unit("01", [node("a", "firme")]), unit("02", [node("b", "liberado", ["a"])])]));
    expect([at(layout, "a").x, at(layout, "b").x]).toEqual([116, 116]);
  });

  it("encurta o titulo da faixa e quebra o rotulo longo", () => {
    const long = { ...node("a", "liberado"), label: "regressão linear múltipla com interações" };
    const layout = layoutTrail(
      trail([{ ...unit("01", [long, node("b", "liberado")]), title: "Uma unidade com um título comprido demais para a faixa" }]),
    );
    expect(layout.bands[0]?.shortTitle.endsWith("…")).toBe(true);
    expect(at(layout, "a").lines).toEqual(["regressão linear", "múltipla com…"]);
  });
});

describe("fitLines", () => {
  it("quebra nas palavras e corta o resto com reticencias", () => {
    expect(fitLines("curto", 10, 2)).toEqual(["curto"]);
    expect(fitLines("um dois tres quatro", 8, 2)).toEqual(["um dois", "tres…"]);
    expect(fitLines("palavragrandedemais", 8, 1)).toEqual(["palavra…"]);
  });
});
