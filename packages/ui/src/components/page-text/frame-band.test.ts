import { describe, expect, it } from "bun:test";
import { onFrameBand } from "./frame-band";

const BOX = { left: 100, top: 100, right: 300, bottom: 200 };

describe("onFrameBand", () => {
  it("selects on the border and edits in the middle", () => {
    expect(onFrameBand(BOX, { x: 102, y: 150 }, "mouse")).toBe(true);
    expect(onFrameBand(BOX, { x: 200, y: 198 }, "mouse")).toBe(true);
    expect(onFrameBand(BOX, { x: 200, y: 150 }, "mouse")).toBe(false);
  });

  it("is wider for touch", () => {
    expect(onFrameBand(BOX, { x: 108, y: 150 }, "mouse")).toBe(false);
    expect(onFrameBand(BOX, { x: 108, y: 150 }, "touch")).toBe(true);
  });

  it("ignores points outside and keeps small frames editable", () => {
    expect(onFrameBand(BOX, { x: 90, y: 150 }, "mouse")).toBe(false);
    const line = { left: 0, top: 0, right: 200, bottom: 12 };
    expect(onFrameBand(line, { x: 100, y: 6 }, "touch")).toBe(false);
    expect(onFrameBand(line, { x: 100, y: 1 }, "touch")).toBe(true);
  });
});
