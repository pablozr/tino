import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { OverviewCourse } from "@tino/core";
import { ArchiveMenu, SidebarCourse } from "./SidebarCourse.tsx";

const lesson = (id: string) => ({ id, title: id, summary: "s", minutes: 10, hasCheck: false, written: true as const });
const course: OverviewCourse = {
  id: "sd",
  title: "Sistemas distribuídos",
  goal: "g",
  lessons: [lesson("01-intro"), lesson("02-filas")],
  planned: [],
  total: 5,
  done: 1,
  completed: ["01-intro"],
  next: { id: "02-filas", title: "Filas" },
  archived: false,
  lastActivityAt: null,
};

const now = new Date("2026-12-01T12:00:00Z");
const onArchive = () => {};
const render = (value: OverviewCourse, props: { current?: boolean; lessonId?: string } = {}) =>
  renderToStaticMarkup(<SidebarCourse course={value} current={props.current ?? false} lessonId={props.lessonId} now={now} onArchive={onArchive} />);

/** Nome lido pelo leitor de tela: `aria-labelledby` junta o título (idioma do conteúdo) e o progresso (idioma da interface). */
function linkName(html: string) {
  const ids = /<a href="#\/estudo\/sd"[^>]*aria-labelledby="([^"]+)"/.exec(html)?.[1]?.split(" ") ?? [];
  const [titleId = "", metaId = ""] = ids;
  const title = new RegExp(`<span id="${titleId}"[^>]*lang="([^"]+)"[^>]*>([^<]*)<span class="sr-only">,</span>`).exec(html);
  const metaStart = html.indexOf(`<span id="${metaId}"`);
  const meta = [...html.slice(metaStart, html.indexOf("</a>", metaStart)).matchAll(/>([^<]*)/g)].map((m) => m[1]).join("");
  return { ids, titleLang: title?.[1], title: title?.[2], meta, name: `${title?.[2] ?? ""}, ${meta}` };
}

describe("SidebarCourse", () => {
  it("abre o estudo e diz o progresso no nome do link, com o anel só visual", () => {
    const html = render(course);
    expect(html).toContain('href="#/estudo/sd"');
    expect(html).not.toContain("aria-label=");
    expect(linkName(html)).toMatchObject({ titleLang: "pt-BR", title: "Sistemas distribuídos", meta: "1 de 5 aulas", name: "Sistemas distribuídos, 1 de 5 aulas" });
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(html).not.toContain('role="img"');
    expect(html).toContain("var(--accent-text)");
    expect(html).not.toContain("aria-current");
  });

  it("diz o tempo por extenso no nome do link", () => {
    const html = render({ ...course, lastActivityAt: "2026-11-28T12:00:00Z" });
    expect(linkName(html).name).toBe("Sistemas distribuídos, 1 de 5 aulas, há 3 dias");
    expect(html).toContain(">há 3 d<");
  });

  it("o tempo visível diz que é desde o último estudo, e o nome do link continua por extenso (card 240)", () => {
    const html = render({ ...course, lastActivityAt: "2026-11-27T12:00:00Z" });
    expect(linkName(html).name).toBe("Sistemas distribuídos, 1 de 5 aulas, há 4 dias");
  });

  it("deixa a forma curta do tempo fora do link e só visual, para o texto do link caber no nome dele (card 258)", () => {
    const html = render({ ...course, lastActivityAt: "2026-11-27T12:00:00Z" });
    const linkContent = html.slice(html.indexOf(">", html.indexOf("<a ")), html.indexOf("</a>"));
    expect(linkContent).toContain("Sistemas distribuídos");
    // O nome por extenso fica no nome do link; a forma curta "há 4 d" continua fora do link.
    expect(linkContent).not.toContain(">há 4 d<");
    expect(linkName(html).meta).toBe("1 de 5 aulas, há 4 dias");
    expect(html).toMatch(/<\/a><span class="[^"]*" aria-hidden="true">há 4 d<\/span>/);
  });

  it("pinta o anel de ok quando todas as aulas estão concluídas", () => {
    const html = render({ ...course, done: 5 });
    expect(html).toContain("var(--ok)");
    expect(html).not.toContain("var(--accent-text)");
  });

  it("mostra o tempo relativo só com atividade", () => {
    expect(render(course)).not.toContain("min<");
    expect(render({ ...course, lastActivityAt: "2026-12-01T11:55:00Z" })).toContain(">há 5 min<");
  });

  it("marca o estudo aberto e mostra a aula atual e a próxima", () => {
    const html = render(course, { current: true });
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("02-filas");
    expect(html).toContain('href="#/estudo/sd?lesson=02-filas"');
  });

  it("não mostra sub-linhas fora do estudo aberto", () => {
    expect(render(course)).not.toContain("?lesson=");
  });

  it("anuncia o painel de opções fechado, sem prometer um menu ARIA (card 265)", () => {
    const html = render(course);
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("aria-haspopup");
    expect(html).not.toContain("aria-controls");
    expect(html).not.toContain('role="menu"');
  });

  it("o painel aberto é uma lista de botões comuns, sem role=menu nem menuitem (card 265)", () => {
    const html = renderToStaticMarkup(<ArchiveMenu archived={false} onChoose={onArchive} onClose={onArchive} id="opcoes" />);
    expect(html).toContain('id="opcoes"');
    expect(html).toContain('<button type="button"');
    expect(html).not.toContain("role=");
  });

  it("rotula o item do menu conforme o estado", () => {
    const menu = (archived: boolean) => renderToStaticMarkup(<ArchiveMenu archived={archived} onChoose={onArchive} onClose={onArchive} />);
    expect(menu(false)).toContain("Arquivar");
    expect(menu(true)).toContain("Desarquivar");
  });
});
