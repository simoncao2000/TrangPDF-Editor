import { expect, it } from "bun:test";
import { pickStripTop, type RectLike } from "./reveal-line";

/**
 * Builds a rectangle at a given top.
 * @param top The top in pixels.
 * @param size The width and height in pixels.
 * @returns A rectangle.
 */
function rect(top: number, size = 40): RectLike {
  return { top, bottom: top + size, width: size, height: size };
}

it("picks the smallest top below the line", () => {
  expect(pickStripTop([rect(700), rect(500), rect(300)], 400)).toBe(500);
});

it("ignores zero-size and offscreen candidates", () => {
  const hidden: RectLike = { top: 450, bottom: 450, width: 0, height: 0 };
  expect(pickStripTop([hidden, rect(-10), rect(600)], 400)).toBe(600);
});

it("returns undefined when nothing qualifies", () => {
  expect(pickStripTop([rect(100)], 400)).toBeUndefined();
});
