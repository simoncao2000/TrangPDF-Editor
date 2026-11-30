import { describe, expect, it } from "bun:test";
import type { PageTextObject, TextRun } from "./page-text";
import { layoutParagraph, paragraphLayoutOf, paragraphRuns } from "./paragraph-layout";

const BLACK = { r: 0, g: 0, b: 0 };
const STYLE = { family: "sans", bold: false, italic: false } as const;

/** @param id The id. @param text The text. @param x Left edge. @param y Baseline. @returns A line. */
function line(id: string, text: string, x: number, y: number): PageTextObject {
  const run: TextRun = {
    text,
    fontSize: 10,
    bold: false,
    italic: false,
    underline: false,
    color: BLACK,
    baseline: { x, y },
  };
  return {
    id,
    text,
    bounds: { x, y: y - 2, width: 100, height: 12 },
    fontSize: 10,
    color: BLACK,
    style: STYLE,
    runs: [run],
  };
}

const LINES = [line("a", "• one two", 50, 700), line("b", "three-", 62, 686), line("c", "four", 62, 672)];

describe("paragraph layout", () => {
  it("reads the indent, pitch and first baseline from the lines", () => {
    expect(paragraphLayoutOf(LINES)).toEqual({ firstLeft: 50, restLeft: 62, right: 162, baseline: 700, pitch: 14 });
  });

  it("joins the lines into one flow", () => {
    expect(
      paragraphRuns(LINES)
        .map(({ text }) => text)
        .join(""),
    ).toBe("• one two three-four");
  });

  it("places wrapped lines one pitch apart, continuation lines at the hanging indent", () => {
    const layout = paragraphLayoutOf(LINES);
    const placed = layoutParagraph(paragraphRuns(LINES), { ...layout, right: 90 }, (run) => run.text.length * 5)!;
    expect(placed.map(({ origin }) => origin)).toEqual(
      placed.map((_, index) => ({ x: index ? 62 : 50, y: 700 - index * 14 })),
    );
    expect(placed.length).toBeGreaterThan(2);
  });
});
