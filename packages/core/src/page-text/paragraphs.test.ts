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
 * Builds a text fragment the way the engine reports it.
 * @param spec Where and how the fragment is set.
 * @returns The fragment.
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

/** A LaTeX-like résumé: every font switch, separator and bullet glyph is its own text object. */
function resumePage(): PageTextObject[] {
  const b = (id: string, text: string, at: readonly [number, number, number], style = REGULAR) =>
    line({ id, text, x: at[0], baseline: at[1], width: at[2], style });
  return [
    line({ id: "name", text: "Simon Cao", x: 230, baseline: 780, width: 150, size: 24, style: BOLD }),
    b("c1", "715-555-0100", [150, 755, 70]),
    b("c2", "|", [226, 755, 4]),
    b("c3", "me@example.com", [236, 755, 80]),
    b("c4", "|", [322, 755, 4]),
    b("c5", "linkedin.com/in/me", [332, 755, 90]),
    line({ id: "edu", text: "EDUCATION", x: 50, baseline: 725, width: 70, size: 12, style: BOLD }),
    b("e1", "University of Somewhere", [50, 708, 150], BOLD),
    b("e1d", "Sep 2022", [480, 708, 60]),
    b("e2", "Bachelor of Science", [50, 696, 110]),
    b("e3", "Vancouver, BC", [50, 684, 80]),
    b("e3d", "Apr 2026", [480, 684, 60]),
    b("e4", "Diploma in Computing", [50, 672, 120]),
    line({ id: "exp", text: "EXPERIENCE", x: 50, baseline: 640, width: 80, size: 12, style: BOLD }),
    b("t1", "Software Development Intern", [50, 622, 170], BOLD),
    b("t1d", "May 2026", [480, 622, 60]),
    b("t2a", "ShyftFi LLC (Remote)", [50, 610, 100]),
    b("t2b", "Python, Odoo, AWS, Jira", [156, 610, 120]),
    b("m1", "•", [62, 592, 4]),
    b("x1", "Built the invoicing pipeline", [72, 592, 200]),
    b("m2", "•", [62, 580, 4]),
    b("x2a", "Shipped the editor to a million users across", [72, 580, 470]),
    b("x2b", "every platform", [72, 568, 100]),
    b("m3", "•", [62, 556, 4]),
    b("x3", "Cut load time by half", [72, 556, 200]),
    b("m4", "•", [62, 544, 4]),
    b("x4", "Wrote the test suite", [72, 544, 150]),
    b("v1", "President", [50, 520, 50], BOLD),
    b("v2", ", Habitat for Humanity", [104, 520, 110]),
    b("v3", "|", [220, 520, 4]),
    b("v4", "Volunteer, Food Bank", [230, 520, 110]),
    b("v1d", "2019", [480, 520, 60]),
    line({ id: "skills", text: "TECHNICAL SKILLS", x: 50, baseline: 490, width: 120, size: 12, style: BOLD }),
    ...[0, 1, 2, 3, 4, 5].flatMap((i) => [
      line({ id: `k${i}l`, text: "Label:", x: 50, baseline: 472 - 12 * i, width: 50, boldLabel: true }),
      b(`k${i}t`, "TypeScript, Go, Rust".slice(0, 12 + 3 * i), [104, 472 - 12 * i, 90 + 15 * i]),
    ]),
  ];
}

describe("groupParagraphs", () => {
  test("groups a LaTeX résumé the way a word processor frames it", () => {
    expect(ids(resumePage())).toEqual([
      ["name"],
      ["c1", "c2", "c3", "c4", "c5"],
      ["edu"],
      ["e1", "e2", "e3", "e4"],
      ["e1d"],
      ["e3d"],
      ["exp"],
      ["t1", "t2a", "t2b"],
      ["t1d"],
      ["m1", "x1", "m2", "x2a", "x2b", "m3", "x3", "m4", "x4"],
      ["v1", "v2", "v3", "v4"],
      ["v1d"],
      ["skills"],
      ["k0l", "k0t", "k1l", "k1t", "k2l", "k2t", "k3l", "k3t", "k4l", "k4t", "k5l", "k5t"],
    ]);
  });

  test("marks hard breaks between bullet items and soft wraps inside one", () => {
    const bullets = groupParagraphs(resumePage()).find((p) => p.id === "para:m1")!;
    expect(bullets.lines.map((l) => l.hardBreakAfter)).toEqual([true, false, true, true, true]);
    expect(bullets.lines.map((l) => l.marker?.lineId)).toEqual(["m1", "m2", undefined, "m3", "m4"]);
    expect(bullets.lines[1]?.lineIds).toEqual(["m2", "x2a"]);
  });

  test("breaks between labelled lines", () => {
    const skills = groupParagraphs(resumePage()).find((p) => p.id === "para:k0l")!;
    expect(skills.lines.map((l) => l.hardBreakAfter)).toEqual([true, true, true, true, true, true]);
  });

  test("wraps a plain paragraph softly", () => {
    const page = [
      line({ id: "d1", text: "I build tools that make documents easy to change", x: 50, baseline: 640, width: 498 }),
      line({ id: "d2", text: "keep their layout intact while people edit them", x: 50, baseline: 628, width: 500 }),
      line({ id: "d3", text: "browser.", x: 50, baseline: 616, width: 40 }),
    ];
    const [paragraph, ...rest] = groupParagraphs(page);
    expect(rest).toEqual([]);
    expect(paragraph?.lines.map((l) => l.hardBreakAfter)).toEqual([false, false, true]);
  });

  test("keeps a heading with a rule below it apart from the body", () => {
    const page = [
      line({ id: "h", text: "Projects", x: 50, baseline: 700, width: 60 }),
      line({ id: "p1", text: "First project line", x: 50, baseline: 676, width: 200 }),
      line({ id: "p2", text: "second project line", x: 50, baseline: 664, width: 200 }),
    ];
    expect(ids(page)).toEqual([["h"], ["p1", "p2"]]);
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
