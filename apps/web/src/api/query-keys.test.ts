import { describe, expect, it } from "vitest";
import { keysForTopics, queryKeys } from "./query-keys.ts";

describe("keysForTopics", () => {
  it("joins the keys of each topic without repeating any", () => {
    const keys = keysForTopics(["progress", "today"]);
    expect(keys).toHaveLength(new Set(keys.map((key) => JSON.stringify(key))).size);
    expect(keys).toEqual(
      expect.arrayContaining([queryKeys.overview, queryKeys.today, queryKeys.lesson, queryKeys.board, queryKeys.trail]),
    );
    expect(keys).toHaveLength(5);
  });

  it("invalidates the mistakes when assessments change", () => {
    expect(keysForTopics(["assessments"])).toContainEqual(queryKeys.mistakes);
  });

  it("invalidates the calibration when assessments change", () => {
    expect(keysForTopics(["assessments"])).toContainEqual(queryKeys.calibration);
  });

  it("opens the next step again when a course changes", () => {
    expect(keysForTopics(["courses"])).toContainEqual(queryKeys.today);
  });

  it("returns no keys for no topics", () => {
    expect(keysForTopics([])).toEqual([]);
  });
});
