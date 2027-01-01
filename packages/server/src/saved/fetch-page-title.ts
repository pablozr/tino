import { lookup as dnsLookup } from "node:dns";
import { lookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP } from "node:net";
import type { LookupFunction } from "node:net";
import { Readable } from "node:stream";

interface RequestInit {
  signal: AbortSignal;
  headers: Record<string, string>;
}

interface FetchTitleDeps {
  fetch: (url: URL, init: RequestInit) => Promise<Response>;
  lookup: (host: string) => Promise<{ address: string }[]>;
  timeoutMs: number;
}

const defaultDeps: FetchTitleDeps = { fetch: requestPage, lookup: (host) => lookup(host, { all: true }), timeoutMs: 3000 };

const MAX_BYTES = 512 * 1024;
const MAX_REDIRECTS = 3;

const blocked = new BlockList();
for (const [net, prefix] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4]] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
// ::/96 (IPv4-compatível, cobre :: e ::1), NAT64 e 6to4 embutem um IPv4 que pode ser interno.
for (const [net, prefix] of [["::", 96], ["64:ff9b::", 96], ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) blocked.addSubnet(net, prefix, "ipv6");

// O Tino não acessa o X: o link fica guardado sem título buscado.
const REFUSED_DOMAINS = ["x.com", "twitter.com", "t.co"];

function isRefusedDomain(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/, "");
  return REFUSED_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

/** `::ffff:a.b.c.d` (ou a forma hexadecimal que o URL normaliza) vira o IPv4 embutido. */
function embeddedIpv4(address: string): string | null {
  const match = address.match(/^::ffff:(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/i);
  if (match === null) return null;
  if (match[1] !== undefined) return match[1];
  const high = Number.parseInt(match[2] ?? "0", 16);
  const low = Number.parseInt(match[3] ?? "0", 16);
  return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
}

function isBlockedAddress(address: string): boolean {
  const ipv4 = embeddedIpv4(address);
  if (ipv4 !== null) return blocked.check(ipv4, "ipv4");
  return blocked.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");
}

// O nome é resolvido aqui (pré-check) e de novo na conexão; o `guardedLookup` revalida cada endereço na conexão, inclusive a cada redirect, então DNS rebinding não passa.
async function isPublicHost(hostname: string, deps: FetchTitleDeps, signal: AbortSignal): Promise<boolean> {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost")) return false;
  if (isIP(host) !== 0) return !isBlockedAddress(host);
  const aborted = new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
  const addresses = await Promise.race([deps.lookup(host), aborted]);
  return addresses.length > 0 && addresses.every(({ address }) => !isBlockedAddress(address));
}

/** `lookup` para `http.request`: recusa a conexão se algum endereço resolvido for local ou privado. */
export const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error !== null) return callback(error, []);
    const first = addresses[0];
    if (first === undefined || addresses.some(({ address }) => isBlockedAddress(address))) return callback(new Error("endereço local ou privado"), []);
    if (options.all === true) return callback(null, addresses);
    callback(null, first.address, first.family);
  });
};

/** GET com `guardedLookup`; IP literal não passa pelo lookup, por isso `fetchPageTitle` checa antes. */
export function requestPage(url: URL, init: RequestInit): Promise<Response> {
  const request = url.protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const req = request(url, { method: "GET", headers: init.headers, signal: init.signal, lookup: guardedLookup }, (res) => {
      const status = res.statusCode ?? 0;
      const headers = new Headers();
      for (const [name, value] of Object.entries(res.headers)) if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
      // `new Response` lança com status fora de 200–599; dentro deste callback isso derrubaria o processo.
      try {
        resolve(new Response(status === 204 || status === 304 ? null : (Readable.toWeb(res) as ReadableStream), { status, headers }));
      } catch (error) {
        res.destroy();
        reject(error);
      }
    });
    req.on("error", reject);
    req.end();
  });
}

async function readBody(res: Response): Promise<Buffer> {
  const reader = res.body?.getReader();
  if (reader === undefined) return Buffer.alloc(0);
  const chunks: Buffer[] = [];
  let size = 0;
  let seen = "";
  while (size < MAX_BYTES && !/<\/title\s*>/i.test(seen)) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = Buffer.from(value);
    chunks.push(chunk);
    size += chunk.length;
    seen += chunk.toString("latin1");
  }
  await reader.cancel();
  return Buffer.concat(chunks).subarray(0, MAX_BYTES);
}

function decode(body: Buffer, contentType: string): string {
  const label =
    contentType.match(/charset=["']?([^;"'\s]+)/i)?.[1] ??
    body.subarray(0, 1024).toString("latin1").match(/<meta[^>]+charset=["']?([^"'\s>;/]+)/i)?.[1] ??
    "utf-8";
  try {
    return new TextDecoder(label).decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}

const namedEntities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"' };

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot);/gi, (entity, name: string) => {
    if (!name.startsWith("#")) return namedEntities[name.toLowerCase()] ?? entity;
    const code = name[1]?.toLowerCase() === "x" ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

/** Título da página (`<title>`) de um link http(s) público, ou null; nunca lança. */
export async function fetchPageTitle(url: string, deps: FetchTitleDeps = defaultDeps): Promise<string | null> {
  try {
    const signal = AbortSignal.timeout(deps.timeoutMs);
    let current = new URL(url);
    for (let redirects = 0; ; redirects++) {
      if (current.protocol !== "http:" && current.protocol !== "https:") return null;
      if (isRefusedDomain(current.hostname)) return null;
      if (!(await isPublicHost(current.hostname, deps, signal))) return null;
      const res = await deps.fetch(current, { signal, headers: { accept: "text/html,application/xhtml+xml" } });
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location !== null) {
        await res.body?.cancel();
        if (redirects === MAX_REDIRECTS) return null;
        current = new URL(location, current);
        continue;
      }
      const contentType = res.headers.get("content-type") ?? "";
      if (!res.ok || !/^(text\/html|application\/xhtml\+xml)\b/i.test(contentType)) {
        await res.body?.cancel();
        return null;
      }
      const html = decode(await readBody(res), contentType);
      const raw = html.match(/<title[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1];
      const title = decodeEntities(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
      return title === "" ? null : title;
    }
  } catch {
    return null;
  }
}
