import { describe, expect, it } from "vitest";
import { checkPortOccupant } from "./port-occupant.ts";

const answer = (body: unknown) => (async () => new Response(JSON.stringify(body))) as unknown as typeof fetch;
const check = (fake: typeof fetch) => checkPortOccupant({ fetch: fake, port: 47821, vaultHash: "aaaaaaaaaaaa" });

describe("checkPortOccupant", () => {
  it("outro Tino com outro cofre", async () => {
    expect(await check(answer({ app: "tino", pid: 1, vaultHash: "bbbbbbbbbbbb" }))).toBe("other-vault");
  });

  it("o mesmo cofre, Tino antigo sem hash, outro programa ou sem resposta ficam como antes", async () => {
    expect(await check(answer({ app: "tino", pid: 1, vaultHash: "aaaaaaaaaaaa" }))).toBe("unknown");
    expect(await check(answer({ app: "tino", pid: 1 }))).toBe("unknown");
    expect(await check(answer({ app: "outro", vaultHash: "bbbbbbbbbbbb" }))).toBe("unknown");
    expect(await check(answer("ok"))).toBe("unknown");
    expect(await check((async () => Promise.reject(new Error("recusado"))) as unknown as typeof fetch)).toBe("unknown");
  });
});
