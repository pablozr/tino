import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CollapsibleNav } from "./CollapsibleNav.tsx";

const render = () =>
  renderToStaticMarkup(
    <CollapsibleNav label="Principal" className="barra">
      <a href="#/hoje">Hoje</a>
    </CollapsibleNav>,
  );

describe("CollapsibleNav", () => {
  it("vem antes da lista um botão Menu com nome, fechado e ligado à lista", () => {
    const html = render();
    const id = html.match(/aria-controls="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toMatch(/<button type="button"[^>]*aria-expanded="false"/);
    expect(html).toContain('<span class="sr-only">Menu</span>');
    expect(html).toContain(`<nav id="${id}" aria-label="Principal" class="barra" data-open="false">`);
    expect(html.indexOf("<button")).toBeLessThan(html.indexOf("<nav"));
  });

  it("o ícone do botão é só visual", () => {
    expect(render()).toMatch(/<button[^>]*><svg[^>]*aria-hidden="true"/);
  });
});
