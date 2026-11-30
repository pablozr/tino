import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, resolveAppFile } from "./app-files";

const dist = resolve("web-dist");

describe("resolveAppFile", () => {
  it("serve index.html na raiz", () => {
    expect(resolveAppFile(dist, "/")).toBe(join(dist, "index.html"));
  });

  it("resolve arquivos de assets", () => {
    expect(resolveAppFile(dist, "/assets/app-1.js")).toBe(join(dist, "assets", "app-1.js"));
  });

  it("recusa path traversal, inclusive codificado", () => {
    expect(resolveAppFile(dist, "/../secret.txt")).toBeNull();
    expect(resolveAppFile(dist, "/%2e%2e/secret.txt")).toBeNull();
    expect(resolveAppFile(dist, "/..%5Csecret.txt")).toBeNull();
    expect(resolveAppFile(dist, "/%E0%A4%A")).toBeNull();
  });
});

describe("contentSecurityPolicy", () => {
  it("só deixa o app falar com o servidor local na porta dele", () => {
    expect(contentSecurityPolicy(47821)).toContain("connect-src http://127.0.0.1:47821;");
  });
});
