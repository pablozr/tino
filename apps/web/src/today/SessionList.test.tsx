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

  it("inclui um visto recortado na cor do texto só no item feito", () => {
    expect(render(undefined).match(/fill="currentColor" stroke="none" fill-rule="evenodd"/g)).toHaveLength(1);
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

  it.each(["b", undefined])("mantém as três paradas na ordem visual e os atalhos (seleção: %s)", (selected) => {
    const html = render(selected);
    expect(html).not.toContain("tabindex");
    expect(html.match(/data-session-row="."/g)).toEqual(['data-session-row="a"', 'data-session-row="b"', 'data-session-row="c"']);
    expect(html.match(/aria-keyshortcuts="ArrowUp ArrowDown"/g)).toHaveLength(3);
  });

  it("subtítulo longo vai para baixo e vira descrição: o nome lido é só título, estado e minutos", () => {
    const long = "Aula 04 · como o líder confirma escritas e como as réplicas podem atrasar quando a rede fica lenta";
    const html = renderToStaticMarkup(
      <SessionList
        items={[{ id: "l", kind: "lesson", title: "Replicação com líder", subtitle: long, minutes: 20, status: "pending", lessonRef: ref }]}
        selectedId={undefined}
        currentId="l"
        onSelect={() => {}}
        onOpen={() => {}}
      />,
    );
    const describedBy = html.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(describedBy).toBeTruthy();
    // O subtítulo é a descrição da linha e fica fora do nome (aria-hidden), inteiro no texto para o corte visual.
    // O rótulo "Aula 04 · " é da interface e o resumo leva o idioma do próprio texto (card 364).
    const button = html.slice(html.indexOf("<button"), html.indexOf("</button>"));
    const subtitleId = button.match(/id="([^"]+)" class="[^"]*subtitle/)?.[1];
    expect(subtitleId).toBe(describedBy);
    // O subtítulo inteiro fica no texto para o corte visual: prefixo da interface e resumo com o idioma do texto.
    expect(button).toContain('<span>Aula 04 · </span><span lang="pt-BR">como o líder confirma escritas e como as réplicas podem atrasar quando a rede fica lenta</span>');
    // Os minutos vêm antes do subtítulo: ficam na linha do título.
    expect(html.indexOf("20 min")).toBeLessThan(html.indexOf("como o líder"));
    // O nome lido é só título, estado e minutos; o subtítulo (aria-hidden) vem depois e fica fora dele.
    expect(button).toContain('<span lang="pt-BR">Replicação com líder</span>');
    expect(button).toContain(", próximo item");
    expect(button.indexOf("Replicação com líder")).toBeLessThan(button.indexOf(", próximo item"));
    expect(button.indexOf(", próximo item")).toBeLessThan(button.indexOf("20 min"));
    expect(button.indexOf("20 min")).toBeLessThan(button.indexOf("Aula 04 · "));
  });

  it("item sem subtítulo não aponta descrição", () => {
    const html = render(undefined);
    expect(html.match(/aria-describedby=/g)).toHaveLength(2);
    expect(html).not.toContain('data-session-row="c" aria-describedby');
  });
});
