import { describe, expect, it } from "bun:test";
import {
  detectAlignment,
  detectSpacing,
  groupItems,
  planAlignment,
  planSizeGuard,
  planSpacing,
  type LayoutLine,
} from "./paragraph-layout";

const SIZE = 10;

/** Where a test line sits. */
interface At {
  readonly left: number;
  readonly right: number;
  readonly baseline: number;
  readonly marker?: boolean;
}

/**
 * @param id The fragment id.
 * @param at Its position.
 * @returns A line.
 */
function line(id: string, at: At): LayoutLine {
  const { left, right, baseline, marker = false } = at;
  return {
    ids: marker ? [`${id}-m`, id] : [id],
    left,
    right,
    top: baseline + 8,
    bottom: baseline - 2,
    baseline,
    fontSize: SIZE,
    marker,
  };
}

const PLAIN = [
  line("a", { left: 100, right: 300, baseline: 700 }),
  line("b", { left: 100, right: 250, baseline: 688 }),
  line("c", { left: 100, right: 280, baseline: 676 }),
];
const BULLETS = [
  line("a", { left: 100, right: 300, baseline: 700, marker: true }),
  line("a2", { left: 112, right: 260, baseline: 688 }),
  line("b", { left: 100, right: 220, baseline: 676, marker: true }),
];

describe("alignment", () => {
  it("detects left, right and centre, and mixed", () => {
    expect(detectAlignment(PLAIN)).toBe("left");
    const right = [
      line("a", { left: 100, right: 300, baseline: 700 }),
      line("b", { left: 150, right: 300, baseline: 688 }),
    ];
    expect(detectAlignment(right)).toBe("right");
    const centre = [
      line("a", { left: 100, right: 300, baseline: 700 }),
      line("b", { left: 150, right: 250, baseline: 688 }),
    ];
    expect(detectAlignment(centre)).toBe("center");
    expect(
      detectAlignment([
        line("a", { left: 100, right: 300, baseline: 700 }),
        line("b", { left: 120, right: 250, baseline: 688 }),
      ]),
    ).toBeNull();
  });

  it("moves each line to the right edge", () => {
    const moves = planAlignment(PLAIN, "right");
    expect(moves).toEqual([
      { id: "b", dx: 50, dy: 0 },
      { id: "c", dx: 20, dy: 0 },
    ]);
  });

  it("centres lines on the block centre", () => {
    expect(planAlignment(PLAIN, "center").find((move) => move.id === "b")?.dx).toBe(25 - 0);
  });

  it("moves a bullet, its marker and its hanging lines together", () => {
    expect(groupItems(BULLETS).map((item) => item.length)).toEqual([2, 1]);
    const moves = planAlignment(BULLETS, "right");
    const byId = Object.fromEntries(moves.map((move) => [move.id, move.dx]));
    expect(byId["b-m"]).toBe(byId.b);
    expect(byId.b).toBe(80);
    expect(byId["a2"]).toBeUndefined();
    expect(planAlignment(BULLETS, "left")).toEqual([]);
  });
});

describe("spacing", () => {
  it("reads line spacing from the gaps", () => {
    expect(detectSpacing(PLAIN)).toEqual({ lineSpacing: 1.2, before: 0, after: 0 });
  });

  it("keeps the first baseline and spaces lines by ratio", () => {
    const moves = planSpacing(PLAIN, { lineSpacing: 2, before: 0, after: 0 }, detectSpacing(PLAIN));
    expect(moves).toEqual([
      { id: "b", dx: 0, dy: -8 },
      { id: "c", dx: 0, dy: -16 },
    ]);
  });

  it("adds extra room between items only", () => {
    const moves = planSpacing(BULLETS, { lineSpacing: 1.2, before: 0, after: 6 }, detectSpacing(BULLETS));
    expect(moves.map((move) => move.id)).toEqual(["b-m", "b"]);
    expect(moves[0]!.dy).toBe(-6);
  });
});

describe("size guard", () => {
  it("pushes lines down only as far as needed", () => {
    const tight = [
      line("a", { left: 100, right: 200, baseline: 700 }),
      line("b", { left: 100, right: 200, baseline: 689 }),
    ];
    const guard = planSizeGuard(tight, [2, 2], 400);
    expect(guard.overflow).toBe(false);
    expect(guard.moves).toEqual([{ id: "b", dx: 0, dy: -9 }]);
  });

  it("does nothing when the lines have room, and flags a line past the edge", () => {
    expect(planSizeGuard(PLAIN, [1, 1, 1], 300)).toEqual({ moves: [], overflow: false });
    expect(planSizeGuard(PLAIN, [1.5, 1, 1], 300).overflow).toBe(true);
  });
});
