import { describe, expect, it, vi } from "vitest";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fetchPageTitle, guardedLookup, requestPage } from "./fetch-page-title.ts";
type FetchTitleDeps = NonNullable<Parameters<typeof fetchPageTitle>[1]>;

const html = { "content-type": "text/html; charset=utf-8" };

function page(body: string | Uint8Array, headers: Record<string, string> = html, status = 200): Response {
  return new Response(body, { status, headers });
}

function setup(respond: (url: string) => Response | Promise<Response>, addresses: Record<string, string[]> = {}) {
  const fetch = vi.fn(async (input: URL | string | Request) => respond(String(input)));
  const deps: FetchTitleDeps = {
    fetch: fetch as unknown as FetchTitleDeps["fetch"],
    lookup: async (host) => (addresses[host] ?? ["93.184.216.34"]).map((address) => ({ address })),
    timeoutMs: 3000,
  };
  return { fetch, deps };
}

describe("fetchPageTitle", () => {
  it("devolve o título simples", async () => {
    const { deps } = setup(() => page("<html><head><title>  Olá\n mundo </title></head></html>"));
    expect(await fetchPageTitle("https://example.com/a", deps)).toBe("Olá mundo");
  });

  it("decodifica entidades nomeadas e numéricas", async () => {
    const { deps } = setup(() => page("<title>A &amp; B &lt;c&gt; &quot;d&quot; &#39;e&#39; &#233; &#xE9;</title>"));
    expect(await fetchPageTitle("https://example.com", deps)).toBe("A & B <c> \"d\" 'e' é é");
  });

  it("usa o charset do cabeçalho", async () => {
    const body = Buffer.concat([Buffer.from("<title>"), Buffer.from([0xe9]), Buffer.from("</title>")]);
    const { deps } = setup(() => page(body, { "content-type": "text/html; charset=iso-8859-1" }));
    expect(await fetchPageTitle("https://example.com", deps)).toBe("é");
  });

  it("usa o meta charset quando o cabeçalho não diz", async () => {
    const body = Buffer.concat([Buffer.from('<meta charset="iso-8859-1"><title>'), Buffer.from([0xe9]), Buffer.from("</title>")]);
    const { deps } = setup(() => page(body, { "content-type": "text/html" }));
    expect(await fetchPageTitle("https://example.com", deps)).toBe("é");
  });

  it("devolve null para conteúdo que não é HTML", async () => {
    const { deps } = setup(() => page("<title>x</title>", { "content-type": "application/json" }));
    expect(await fetchPageTitle("https://example.com", deps)).toBeNull();
  });

  it.each(["http://127.0.0.1/", "http://10.1.2.3/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://[::127.0.0.1]/", "http://[64:ff9b::a00:1]/", "http://[2002:a00:1::]/", "http://localhost/", "http://app.localhost/"])("recusa %s sem chamar o fetch", async (url) => {
    const { deps, fetch } = setup(() => page("<title>x</title>"));
    expect(await fetchPageTitle(url, deps)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("recusa nome que resolve para endereço privado", async () => {
    const { deps, fetch } = setup(() => page("<title>x</title>"), { "intranet.test": ["192.168.0.5"] });
    expect(await fetchPageTitle("https://intranet.test", deps)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("segue redirect público e revalida o destino", async () => {
    const { deps } = setup((url) => (url === "https://a.test/" ? page("", { location: "https://b.test/x" }, 302) : page("<title>Destino</title>")));
    expect(await fetchPageTitle("https://a.test/", deps)).toBe("Destino");
  });

  it("recusa redirect para IP privado", async () => {
    const { deps, fetch } = setup(() => page("", { location: "http://169.254.169.254/" }, 302));
    expect(await fetchPageTitle("https://a.test/", deps)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each(["https://x.com/a/status/1", "https://X.COM/a", "https://x.com./a", "https://mobile.x.com/a", "https://twitter.com/a", "https://www.Twitter.com/a", "http://t.co/abc", "https://x.com:8443/a", "https://u:p@x.com/a", "https://%78.com/a"])(
    "não resolve nem pede %s",
    async (url) => {
      const { deps, fetch } = setup(() => page("<title>x</title>"));
      const lookup = vi.fn(deps.lookup);
      expect(await fetchPageTitle(url, { ...deps, lookup })).toBeNull();
      expect(lookup).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it.each(["https://x.com/a", "//t.co/abc", "https://api.twitter.com./a"])("não segue redirect para %s", async (location) => {
    const { deps, fetch } = setup((url) => (url === "https://a.test/" ? page("", { location: "/b" }, 302) : url === "https://a.test/b" ? page("", { location }, 301) : page("<title>x</title>")));
    expect(await fetchPageTitle("https://a.test/", deps)).toBeNull();
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual(["https://a.test/", "https://a.test/b"]);
  });

  it.each(["https://notx.com/", "https://x.com.br/", "https://x.community/", "https://nott.co/", "https://example.com/?u=https://x.com"])("busca o título de %s, que só parece o X", async (url) => {
    const { deps } = setup(() => page("<title>Ok</title>"));
    expect(await fetchPageTitle(url, deps)).toBe("Ok");
  });

  it("aceita 3 redirects e recusa o quarto", async () => {
    const hops = (count: number) =>
      setup((url) => {
        const n = Number(new URL(url).pathname.slice(1) || 0);
        return n < count ? page("", { location: `/${n + 1}` }, 302) : page("<title>fim</title>");
      });
    expect(await fetchPageTitle("https://a.test/", hops(3).deps)).toBe("fim");
    expect(await fetchPageTitle("https://a.test/", hops(4).deps)).toBeNull();
  });

  it("devolve null quando o corpo passa de 512 KiB sem fechar o título", async () => {
    const { deps } = setup(() => page(`<title>${"a".repeat(600 * 1024)}</title>`));
    expect(await fetchPageTitle("https://example.com", deps)).toBeNull();
  });

  it("guardedLookup recusa nome que resolve para endereço local", async () => {
    const error = await new Promise<Error | null>((resolve) => guardedLookup("localhost", { all: true }, (err) => resolve(err)));
    expect(error?.message).toContain("endereço local ou privado");
  });

  it("devolve null quando o fetch lança", async () => {
    const { deps } = setup(() => Promise.reject(new Error("rede")));
    expect(await fetchPageTitle("https://example.com", deps)).toBeNull();
  });
});

describe("requestPage", () => {
  async function serve(status: number, body: string): Promise<{ url: URL; close: () => void }> {
    const server = createServer((_, res) => {
      res.writeHead(status, { "content-type": "text/html" });
      res.end(body);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    return { url: new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`), close: () => server.close() };
  }

  it("devolve o corpo como Response", async () => {
    const { url, close } = await serve(200, "<title>Local</title>");
    try {
      const res = await requestPage(url, { signal: AbortSignal.timeout(3000), headers: {} });
      expect(res.status).toBe(200);
      expect(await res.text()).toBe("<title>Local</title>");
    } finally {
      close();
    }
  });

  it("rejeita status fora de 200–599 sem derrubar o processo", async () => {
    const { url, close } = await serve(999, "");
    try {
      await expect(requestPage(url, { signal: AbortSignal.timeout(3000), headers: {} })).rejects.toThrow();
    } finally {
      close();
    }
  });
});
