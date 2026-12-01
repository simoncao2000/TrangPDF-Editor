import { expect, test } from "bun:test";
import { snapCandidates, snapMove, type SnapBox } from "./snap-guides";

const page = { width: 400, height: 600 };
const other: SnapBox = { left: 100, top: 50, right: 200, bottom: 70, baseline: 66 };
const box: SnapBox = { left: 10, top: 300, right: 60, bottom: 320, baseline: 316 };
const candidates = snapCandidates({ boxes: [other], page });
const base = { box, candidates, page, threshold: 6 };

test("snaps the left edge to another block's left within the threshold", () => {
  const result = snapMove({ ...base, delta: { x: 86, y: 0 } });
  expect(result.offset.x).toBe(90);
  expect(result.guides.x).toBe(100);
});

test("does not snap outside the threshold", () => {
  const result = snapMove({ ...base, delta: { x: 80, y: 0 } });
  expect(result.offset.x).toBe(80);
  expect(result.guides.x).toBeUndefined();
});

test("nearest candidate wins per axis", () => {
  const result = snapMove({ ...base, delta: { x: 143, y: 0 }, threshold: 8 });
  // Left lands on 153, centre on 178, right on 203; the right edge is 3 from 200.
  expect(result.guides.x).toBe(200);
  expect(result.offset.x).toBe(140);
});

test("snaps the block's centre to the page centre", () => {
  const result = snapMove({ ...base, delta: { x: 168, y: 0 } });
  expect(result.guides.x).toBe(200);
});

test("snaps the baseline to another block's baseline", () => {
  const result = snapMove({ ...base, delta: { x: 0, y: -249 } });
  expect(result.offset.y).toBe(-250);
  expect(result.guides.y).toBeDefined();
});

test("disabled returns the raw offset and no guides", () => {
  const result = snapMove({ ...base, delta: { x: 86, y: -249 }, disabled: true });
  expect(result).toEqual({ offset: { x: 86, y: -249 }, guides: {} });
});

test("the snapped result is still clamped to the page", () => {
  const result = snapMove({ ...base, delta: { x: -300, y: 900 } });
  expect(result.offset).toEqual({ x: -10, y: 280 });
});

test("keeps the block inside the page on every side", () => {
  const free = { ...base, candidates: snapCandidates({ boxes: [], page }), threshold: 0 };
  expect(snapMove({ ...free, delta: { x: -80, y: -500 } }).offset).toEqual({ x: -10, y: -300 });
  expect(snapMove({ ...free, delta: { x: 900, y: 900 } }).offset).toEqual({ x: 340, y: 280 });
});

test("shifts a block already at the page edge no further", () => {
  const edge = snapMove({ ...base, candidates: snapCandidates({ boxes: [], page }), delta: { x: -10, y: 0 } });
  expect(edge.offset.x).toBe(-10);
});

test("snaps the vertical midpoint to another block's midpoint", () => {
  const result = snapMove({ ...base, box: { left: 10, top: 290, right: 60, bottom: 330 }, delta: { x: 0, y: -248 } });
  expect(result.offset.y).toBe(-250);
  expect(result.guides.y).toBe(60);
});

test("offers the page edges and centres as snap targets", () => {
  expect(snapCandidates({ boxes: [], page })).toEqual({ xs: [200, 0, 400], ys: [300, 0, 600] });
});
