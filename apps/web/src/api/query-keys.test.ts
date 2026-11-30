import { describe, expect, it } from "vitest";
import { keysForTopics, queryKeys } from "./query-keys.ts";

describe("keysForTopics", () => {
  it("joins the keys of each topic without repeating any", () => {
    const keys = keysForTopics(["progress", "today"]);
    expect(keys).toHaveLength(new Set(keys.map((key) => JSON.stringify(key))).size);
    expect(keys).toEqual(
      expect.arrayContaining([queryKeys.overview, queryKeys.today, queryKeys.lesson, queryKeys.board]),
    );
    expect(keys).toHaveLength(4);
  });

  it("returns no keys for no topics", () => {
    expect(keysForTopics([])).toEqual([]);
  });
});
