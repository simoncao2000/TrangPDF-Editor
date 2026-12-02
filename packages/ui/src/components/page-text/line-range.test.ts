import { expect, test } from "bun:test";
import type { PageFrame, PageTextObject } from "@pdf-editor/core";
import { marqueeIds, readingOrder, rectBetween, selectionLineIds, spanIds, toggleId, unionBounds } from "./line-range";

const frame: PageFrame = { cropBox: { x: 0, y: 0, width: 150, height: 100 }, zoom: 0.75, rotation: 0 };

/** @param id The line id. @param x The PDF left edge. @param y The PDF bottom edge. @returns A sample line. */
function line(id: string, x: number, y: number): PageTextObject {
  return {
    id,
    text: id,
    bounds: { x, y, width: 20, height: 10 },
    fontSize: 10,
    color: { r: 0, g: 0, b: 0 },
    style: { family: "sans", bold: false, italic: false },
  };
}

const first = line("first", 10, 80);
const right = line("right", 80, 80);
const last = line("last", 15, 50);

test("marquee includes every line it touches, even at the edge", () => {
  const lines = readingOrder([last, right, first], frame);
  expect(marqueeIds(lines, rectBetween({ x: 15, y: 40 }, { x: 5, y: 20 }))).toEqual(["first", "last"]);
});

test("shift toggles line membership without changing the original selection", () => {
  const ids = ["first"];
  expect(toggleId(ids, "last")).toEqual(["first", "last"]);
  expect(toggleId(ids, "first")).toEqual([]);
  expect(ids).toEqual(["first"]);
});

test("a reverse drag keeps the same span in reading order", () => {
  const lines = readingOrder([last, right, first], frame);
  expect(spanIds(lines, "last", "first")).toEqual(["first", "right", "last"]);
});

test("selected bounds enclose only the chosen lines", () => {
  expect(unionBounds([first, last])).toEqual({ x: 10, y: 50, width: 25, height: 40 });
});

/** @returns Nothing. */
function checkSelectedLines() {
  expect(
    selectionLineIds(
      [last, right, first],
      [
        { x: 17, y: 54, width: 2, height: 2 },
        { x: 20, y: 82, width: 5, height: 4 },
        { x: 24, y: 78, width: 2, height: 4 },
      ],
      frame,
    ),
  ).toEqual(["first", "last"]);
}

test("selection rectangles match partial lines once each and return IDs in reading order", checkSelectedLines);

/** @returns Nothing. */
function checkUneditableSelection() {
  expect(selectionLineIds([first], [{ x: 30, y: 80, width: 5, height: 10 }], frame)).toEqual([]);
}

test("touching an editable line edge does not make a selection editable", checkUneditableSelection);

test(
  "tight leading selects the best matching line among overlapping bounds",
  /** @returns Nothing. */ () => {
    const neighbor = line("neighbor", 10, 74);
    expect(selectionLineIds([neighbor, first], [{ x: 12, y: 81, width: 8, height: 8 }], frame)).toEqual(["first"]);
  },
);

test(
  "partial text at the edges of a selection stays in its own column",
  /** @returns Nothing. */ () => {
    const second = line("second", 10, 65);
    const nextColumn = line("next column", 29, 80);
    const rects = [
      { x: 24, y: 81, width: 8, height: 8 },
      { x: 10, y: 65, width: 6, height: 10 },
    ];
    expect(selectionLineIds([second, nextColumn, first], rects, frame)).toEqual(["first", "second"]);
  },
);
