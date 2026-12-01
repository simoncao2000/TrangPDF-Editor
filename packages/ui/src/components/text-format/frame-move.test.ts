import { expect, test } from "bun:test";
import { insetBox, pointerDelta } from "./frame-move";

test("pointerDelta is the displacement between two points", () => {
  expect(pointerDelta({ x: 20, y: 20 }, { x: 60, y: 50 })).toEqual({ x: 40, y: 30 });
});

test("insetBox removes the frame padding from every side", () => {
  expect(insetBox({ left: 8, right: 108, top: 18, bottom: 48 }, 2)).toEqual({
    left: 10,
    right: 106,
    top: 20,
    bottom: 46,
  });
});

test("insetBox with no inset returns the same bounds", () => {
  expect(insetBox({ left: 1, right: 2, top: 3, bottom: 4 }, 0)).toEqual({ left: 1, right: 2, top: 3, bottom: 4 });
});
