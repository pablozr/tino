import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openIndexDatabase } from "../schema/open-database.ts";
import { reconcile } from "../sync/reconcile.ts";
import { createFakeSource } from "../testing/fake-source.ts";
import { sampleSession } from "../testing/sample-data.ts";
import { readHistory } from "./history.ts";

let db: DatabaseSync;

beforeEach(async () => {
  db = openIndexDatabase(":memory:", "vault");
  const vault = createFakeSource();
  vault.putSession(sampleSession("2026-11-28"));
  vault.putSession(sampleSession("2026-11-29", { source: "agent" }));
  vault.putToday(sampleSession("2026-11-30", { items: [] }));
  await reconcile(db, vault.source, new Date());
});

afterEach(() => db.close());

describe("readHistory", () => {
  it("devolve as sessões em ordem de data", () => {
    const { sessions } = readHistory(db, null);
    expect(sessions.map((s) => s.date)).toEqual(["2026-11-28", "2026-11-29", "2026-11-30"]);
    expect(sessions[1]).toEqual({ date: "2026-11-29", source: "agent", itemsTotal: 1, itemsDone: 1, minutesPlanned: 15, minutesDone: 15 });
  });

  it("filtra a partir de uma data, inclusive", () => {
    expect(readHistory(db, "2026-11-29").sessions.map((s) => s.date)).toEqual(["2026-11-29", "2026-11-30"]);
  });
});
