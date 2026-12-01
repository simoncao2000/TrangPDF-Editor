import { expect, test } from "bun:test";
import type { PageFrame, PageTextObject } from "@pdf-editor/core";
import { marqueeIds, readingOrder, rectBetween, spanIds, toggleId, unionBounds } from "./line-range";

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
