import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { checkFresh } from "./providerLogin.ts";

const engines = [
  { id: "claude", name: "Claude", status: "available", loginStatus: "logged_in", models: [{ id: "claude-sonnet-5-5", efforts: ["default"] }] },
  { id: "codex", name: "Codex", status: "installed", loginStatus: "not_logged_in", models: [{ id: "gpt-6.2-sol", efforts: ["default"] }] },
];

describe("Conferir login sem o cache do servidor (card 249)", () => {
  beforeEach(() => vi.stubGlobal("location", { search: "", protocol: "http:", port: "" }));
  afterEach(() => vi.unstubAllGlobals());

  it("pede /api/engines?fresh=1 e põe o estado novo na consulta que as telas leem", async () => {
    const fetch = vi.fn(async (_url: string) => new Response(JSON.stringify({ engines })));
    vi.stubGlobal("fetch", fetch);
    const client = new QueryClient();
    client.setQueryData(queryKeys.engines, { engines: [engines[0], { ...engines[1], loginStatus: "logged_in" }] });
    const result = await checkFresh(client);
    expect(String(fetch.mock.calls[0]?.[0])).toMatch(/\/api\/engines\?fresh=1$/);
    expect(result.data?.engines[1]?.loginStatus).toBe("not_logged_in");
    expect(client.getQueryData(queryKeys.engines)).toEqual({ engines });
  });

  it("sem resposta do servidor, devolve vazio e não apaga o que a tela já tinha", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("erro", { status: 500 })));
    const client = new QueryClient();
    client.setQueryData(queryKeys.engines, { engines });
    expect(await checkFresh(client)).toEqual({ data: undefined });
    expect(client.getQueryData(queryKeys.engines)).toEqual({ engines });
  });
});
