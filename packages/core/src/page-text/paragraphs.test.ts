import { describe, expect, test } from "bun:test";
import type { FontStyle, PageTextObject } from "./page-text";
import { groupParagraphs, lineAtPoint } from "./paragraphs";

const REGULAR: FontStyle = { family: "sans", bold: false, italic: false };
const BOLD: FontStyle = { ...REGULAR, bold: true };
const BLACK = { r: 0, g: 0, b: 0 };
const PITCH = 14;

interface Spec {
  readonly id: string;
  readonly text: string;
  readonly x: number;
  readonly baseline: number;
  readonly width: number;
  readonly size?: number;
  readonly style?: FontStyle;
  readonly boldLabel?: boolean;
}

/**
 * Builds a line the way the engine reports it.
 * @param spec Where and how the line is set.
 * @returns The line.
 */
function line(spec: Spec): PageTextObject {
  const size = spec.size ?? 10;
  const style = spec.style ?? REGULAR;
  const run = {
    text: spec.text,
    fontSize: size,
    bold: spec.boldLabel ?? style.bold,
    italic: false,
    underline: false,
    color: BLACK,
    baseline: { x: spec.x, y: spec.baseline },
  };
  return {
    id: spec.id,
    text: spec.text,
    bounds: { x: spec.x, y: spec.baseline - 0.2 * size, width: spec.width, height: 1.2 * size },
    fontSize: size,
    color: BLACK,
    style,
    runs: [run],
  };
}

const ids = (lines: readonly PageTextObject[]) => groupParagraphs(lines).map((p) => p.lineIds);

describe("groupParagraphs", () => {
  test("groups a résumé page", () => {
    const page = [
      line({ id: "name", text: "Jane Doe", x: 50, baseline: 780, width: 120, size: 24, style: BOLD }),
      line({ id: "sec", text: "EXPERIENCE", x: 50, baseline: 740, width: 90, size: 13, style: BOLD }),
      line({ id: "role", text: "Senior Engineer, Acme", x: 50, baseline: 720, width: 140, style: BOLD }),
      line({ id: "date", text: "2020 – 2024", x: 480, baseline: 720, width: 70, style: BOLD }),
      line({ id: "b1", text: "• Led a team of five", x: 50, baseline: 706, width: 200 }),
      line({ id: "b2a", text: "• Shipped the editor to a million users across", x: 50, baseline: 692, width: 500 }),
      line({ id: "b2b", text: "every platform", x: 62, baseline: 678, width: 80 }),
      line({ id: "b3", text: "• Cut load time by half", x: 50, baseline: 664, width: 200 }),
      line({
        id: "d1",
        text: "I build tools that make documents easy to change and",
        x: 50,
        baseline: 640,
        width: 498,
      }),
      line({
        id: "d2",
        text: "keep their layout intact while people edit them in the",
        x: 50,
        baseline: 626,
        width: 500,
      }),
      line({ id: "d3", text: "browser.", x: 50, baseline: 612, width: 40 }),
      line({ id: "s1", text: "Languages: TypeScript, Go", x: 50, baseline: 580, width: 170, boldLabel: true }),
      line({ id: "s2", text: "Tools: Bun, Vite, Playwright", x: 50, baseline: 566, width: 190, boldLabel: true }),
      line({ id: "s3", text: "Cloud: Cloudflare", x: 50, baseline: 552, width: 120, boldLabel: true }),
    ];
    expect(ids(page)).toEqual([
      ["name"],
      ["sec"],
      ["role"],
      ["date"],
      ["b1"],
      ["b2a", "b2b"],
      ["b3"],
      ["d1", "d2", "d3"],
      ["s1", "s2", "s3"],
    ]);
  });

  test("keeps columns apart and reads the left column first", () => {
    const page = [
      line({ id: "r1", text: "Right column first line goes on and on", x: 310, baseline: 700, width: 240 }),
      line({ id: "l1", text: "Left column first line goes on and on", x: 50, baseline: 700, width: 240 }),
      line({ id: "r2", text: "right column second", x: 310, baseline: 686, width: 100 }),
      line({ id: "l2", text: "left column second", x: 50, baseline: 686, width: 100 }),
    ];
    expect(ids(page)).toEqual([
      ["l1", "l2"],
      ["r1", "r2"],
    ]);
  });

  test("leaves rotated text one line per paragraph", () => {
    const side: PageTextObject = {
      ...line({ id: "v1", text: "Sidebar text one", x: 20, baseline: 400, width: 12 }),
      bounds: { x: 20, y: 400, width: 12, height: 90 },
    };
    const next: PageTextObject = {
      ...line({ id: "v2", text: "Sidebar text two", x: 20, baseline: 386, width: 12 }),
      bounds: { x: 20, y: 300, width: 12, height: 90 },
    };
    expect(ids([side, next])).toEqual([["v1"], ["v2"]]);
  });

  test("returns nothing for an empty page", () => {
    expect(groupParagraphs([])).toEqual([]);
  });

  test("bounds are the union of the lines and the id is stable", () => {
    const a = line({ id: "a", text: "first line of a long paragraph here", x: 50, baseline: 700, width: 500 });
    const b = line({ id: "b", text: "second", x: 50, baseline: 700 - PITCH, width: 60 });
    const [paragraph] = groupParagraphs([b, a]);
    expect(paragraph?.id).toBe("para:a");
    expect(paragraph?.bounds).toEqual({ x: 50, y: 700 - PITCH - 2, width: 500, height: 14 + 12 });
  });
});

describe("lineAtPoint", () => {
  test("picks the line under the point", () => {
    const a = line({ id: "a", text: "first line of a long paragraph here", x: 50, baseline: 700, width: 500 });
    const b = line({ id: "b", text: "second", x: 50, baseline: 686, width: 60 });
    const [paragraph] = groupParagraphs([a, b]);
    expect(lineAtPoint([a, b], paragraph!, { x: 60, y: 687 })?.id).toBe("b");
    expect(lineAtPoint([a, b], paragraph!, { x: 60, y: 702 })?.id).toBe("a");
  });

  test("returns the nearest line when the point falls in the gap between lines", () => {
    const a = line({ id: "a", text: "first line of a long paragraph here", x: 50, baseline: 700, width: 500 });
    const b = line({ id: "b", text: "second", x: 50, baseline: 686, width: 60 });
    const [paragraph] = groupParagraphs([a, b]);
    const gapY = (a.bounds.y + b.bounds.y + b.bounds.height) / 2;
    expect(lineAtPoint([a, b], paragraph!, { x: 60, y: gapY + 1 })?.id).toBe("a");
    expect(lineAtPoint([a, b], paragraph!, { x: 60, y: gapY - 1 })?.id).toBe("b");
  });
});
