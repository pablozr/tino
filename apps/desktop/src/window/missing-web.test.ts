import { describe, expect, it } from "vitest";
import { missingWebPage } from "./missing-web";

function html(url: string): string {
  const prefix = "data:text/html;charset=utf-8,";
  expect(url.startsWith(prefix)).toBe(true);
  return decodeURIComponent(url.slice(prefix.length));
}

describe("missingWebPage", () => {
  it("em desenvolvimento, diz o comando e a pasta procurada", () => {
    const page = html(missingWebPage("C:\\repo\\apps\\web\\dist", false));
    expect(page).toContain("npm run build -w @tino/web");
    expect(page).toContain("C:\\repo\\apps\\web\\dist");
  });

  it("empacotado, pede para instalar de novo em vez do comando", () => {
    const page = html(missingWebPage("C:\\Tino\\resources\\web", true));
    expect(page).toContain("Instale de novo");
    expect(page).not.toContain("npm run");
  });

  it("usa texto claro sobre fundo escuro, legível no fundo da janela", () => {
    const page = html(missingWebPage("x", false));
    expect(page).toContain("background:#0E0C0B");
    expect(page).toContain("color:#EDE7DF");
  });

  it("escapa a pasta antes de pôr no HTML", () => {
    const page = html(missingWebPage("C:\\<script>&", false));
    expect(page).not.toContain("<script>");
    expect(page).toContain("&#60;script&#62;&#38;");
  });
});
