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

  it("em inglês, traduz a página inteira", () => {
    const dev = html(missingWebPage("C:\\repo\\apps\\web\\dist", false, "en"));
    expect(dev).toContain('lang="en-US"');
    expect(dev).toContain("Tino couldn't find the interface");
    expect(dev).toContain("Run <code>npm run build -w @tino/web</code> and open it again.");
    expect(dev).toContain("Folder searched:");
    expect(dev).not.toContain("Pasta procurada");
    const packaged = html(missingWebPage("C:\\Tino\\resources\\web", true, "en"));
    expect(packaged).toContain("The Tino installation is incomplete. Install it again.");
    expect(packaged).not.toContain("Instale de novo");
  });

  it("segue o tema do Windows, com texto legível no claro e no escuro", () => {
    const page = html(missingWebPage("x", false));
    expect(page).toContain("background:var(--bg);color:var(--text)");
    expect(page).toContain(":root{color-scheme:light dark;--bg:#0E0C0B;--text:#EDE7DF;");
    expect(page).toContain("@media (prefers-color-scheme:light){:root{--bg:#FDFDFD;--text:#171717;");
  });

  it("escapa a pasta antes de pôr no HTML", () => {
    const page = html(missingWebPage("C:\\<script>&", false));
    expect(page).not.toContain("<script>");
    expect(page).toContain("&#60;script&#62;&#38;");
  });
});
