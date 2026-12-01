import { describe, expect, it } from "bun:test";
import type { PageTextObject, TextRun } from "@pdf-editor/core";
import { runChangeOf, sharedBlockStyle } from "./block-style";

const BLACK = { r: 0, g: 0, b: 0 };
const SIZE = 11;

/**
 * @param id The fragment id.
 * @param patch Style overrides for its one run.
 * @returns A text object.
 */
function line(id: string, patch: Partial<TextRun> = {}): PageTextObject {
  const run: TextRun = {
    text: id,
    fontFamily: "Helvetica",
    fontSize: SIZE,
    bold: false,
    italic: false,
    underline: false,
    color: BLACK,
    ...patch,
  };
  return {
    id,
    text: id,
    bounds: { x: 0, y: 0, width: 10, height: 10 },
    fontSize: run.fontSize,
    color: run.color,
    style: { family: "sans", bold: run.bold, italic: run.italic },
    runs: [run],
  };
}

describe("sharedBlockStyle", () => {
  it("returns the common value of every attribute", () => {
    const style = sharedBlockStyle([line("a"), line("b")], []);
    expect(style).toMatchObject({ fontFamily: "Helvetica", fontSize: SIZE, bold: false, italic: false });
    expect(style.color).toEqual(BLACK);
  });

  it("reports differing attributes as mixed", () => {
    const style = sharedBlockStyle(
      [line("a"), line("b", { bold: true, fontSize: 14, fontFamily: "Times", color: { r: 1, g: 2, b: 3 } })],
      [],
    );
    expect(style).toMatchObject({ fontFamily: null, fontSize: null, color: null, bold: null, italic: false });
  });

  it("lets a marker differ in face and style but not in size or colour", () => {
    const marker = line("m", { fontFamily: "Times", bold: true });
    expect(sharedBlockStyle([marker, line("a")], ["m"])).toMatchObject({ fontFamily: "Helvetica", bold: false });
    const bigger = line("m", { fontSize: 20 });
    expect(sharedBlockStyle([bigger, line("a")], ["m"]).fontSize).toBeNull();
  });
});

describe("runChangeOf", () => {
  it("carries only the changed attributes and the marker ids", () => {
    const shared = sharedBlockStyle([line("a")], []);
    expect(runChangeOf({ fontSize: 14, bold: true }, shared, ["m"])).toEqual({
      fontSize: 14,
      bold: true,
      markerIds: ["m"],
    });
  });
});
