import { describe, expect, it } from "vitest";
import { trayView } from "./tray-view";

describe("trayView", () => {
  it("oferece religar só quando o servidor caiu ou a porta está ocupada", () => {
    expect(trayView("crashed")).toEqual({ tooltip: "Tino · servidor parado", canRetry: true });
    expect(trayView("port-busy").canRetry).toBe(true);
    for (const state of ["starting", "ready", "reused", "stopped"] as const) {
      expect(trayView(state)).toEqual({ tooltip: "Tino", canRetry: false });
    }
  });
});
