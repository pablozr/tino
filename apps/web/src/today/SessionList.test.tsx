import type { SessionItem } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SessionList } from "./SessionList.tsx";

const ref = { courseId: "sd", lessonId: "02-filas" };
const items: SessionItem[] = [
  {
    id: "a",
    kind: "review",
    title: "Revisão",
    subtitle: "4 cartões vencem hoje",
    minutes: 5,
    status: "done",
    lessonRef: ref,
    cards: [{ id: "check", kind: "texto", prompt: "q", status: "pending" }],
  },
  { id: "b", kind: "lesson", title: "Filas e idempotência", subtitle: "Aula 03", minutes: 15, status: "pending", lessonRef: ref },
  { id: "c", kind: "lesson", title: "Decidir", minutes: 5, status: "pending", lessonRef: ref },
];

function render(selectedId: string | undefined) {
  return renderToStaticMarkup(
    <SessionList items={items} selectedId={selectedId} currentId="b" onSelect={() => {}} onOpen={() => {}} />,
  );
}

describe("SessionList", () => {
  it("mostra título, subtítulo e minutos de cada item", () => {
    const html = render(undefined);
    expect(html).toContain("Revisão");
    expect(html).toContain("4 cartões vencem hoje");
    expect(html).toContain("15 min");
    expect(html.match(/<li/g)).toHaveLength(3);
  });

  it("o leitor de tela ouve o estado de cada linha: feito, próximo ou nada", () => {
    const html = render(undefined);
    expect(html.match(/, item feito/g)).toHaveLength(1);
    expect(html.match(/, próximo item/g)).toHaveLength(1);
    expect(html.indexOf(", item feito")).toBeLessThan(html.indexOf("Filas e idempotência"));
    expect(html.indexOf(", próximo item")).toBeGreaterThan(html.indexOf("Filas e idempotência"));
    expect(html.indexOf(", próximo item")).toBeLessThan(html.indexOf(">Decidir<"));
  });

  it("marca só o item selecionado", () => {
    const html = render("b");
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
    expect(html.indexOf("aria-current")).toBeGreaterThan(html.indexOf("Revisão"));
  });

  it("cada linha é um botão que o Tab alcança e o j/k encontra", () => {
    const html = render("b");
    expect(html.match(/<button type="button"[^>]*data-session-row="[abc]"/g)).toHaveLength(3);
  });

  it("só a linha escolhida fica no Tab; as outras ficam para j/k e setas", () => {
    const html = render("b");
    expect(html.match(/tabindex="0"[^>]*data-session-row="b"/g)).toHaveLength(1);
    expect(html.match(/tabindex="-1"[^>]*data-session-row="[ac]"/g)).toHaveLength(2);
    expect(html.match(/aria-keyshortcuts="ArrowUp ArrowDown"/g)).toHaveLength(3);
  });

  it("sem linha escolhida, a primeira fica no Tab", () => {
    const html = render(undefined);
    expect(html.match(/tabindex="0"[^>]*data-session-row="a"/g)).toHaveLength(1);
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
  });
});
