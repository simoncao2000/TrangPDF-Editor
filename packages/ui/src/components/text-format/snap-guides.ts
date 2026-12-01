/** A box in page-local screen pixels. `baseline` is optional when the source has no baseline data. */
export interface SnapBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly baseline?: number;
}

/** Page size in screen pixels. */
export interface SnapPage {
  readonly width: number;
  readonly height: number;
}

/** Positions the dragged block can line up with, in page-local pixels. */
export interface SnapCandidates {
  readonly xs: readonly number[];
  readonly ys: readonly number[];
}

/** The guide lines to show; each axis is absent when nothing snapped. */
export interface SnapGuideLines {
  readonly x?: number;
  readonly y?: number;
}

/** Result of snapping a move. */
export interface SnapResult {
  readonly offset: { readonly x: number; readonly y: number };
  readonly guides: SnapGuideLines;
}

/** Snap distance for a mouse, in screen pixels. */
export const SNAP_THRESHOLD_MOUSE = 6;
/** Snap distance for touch and pen, in screen pixels. */
export const SNAP_THRESHOLD_TOUCH = 8;
/** Gap between a page text line and its outline, in screen pixels. */
export const TEXT_OUTLINE_GAP = 2;
/** Tolerance when checking that a clamped edge still sits on its guide. */
const GUIDE_EPSILON = 0.5;

/** @param pointerType The pointer's type. @returns The snap distance for it in screen pixels. */
export function snapThreshold(pointerType: string): number {
  return pointerType === "mouse" ? SNAP_THRESHOLD_MOUSE : SNAP_THRESHOLD_TOUCH;
}

/**
 * Collects the lines other text blocks and the page offer, once per drag.
 * @param options The other blocks and the page size.
 * @returns The x and y positions worth snapping to.
 */
export function snapCandidates(options: {
  readonly boxes: readonly SnapBox[];
  readonly page: SnapPage;
}): SnapCandidates {
  const xs = [options.page.width / 2, 0, options.page.width];
  const ys = [options.page.height / 2, 0, options.page.height];
  for (const box of options.boxes) {
    xs.push(box.left, (box.left + box.right) / 2, box.right);
    ys.push(box.top, box.bottom);
    if (box.baseline !== undefined) ys.push(box.baseline);
    ys.push((box.top + box.bottom) / 2);
  }
  return { xs, ys };
}

/**
 * @param points The dragged block's edges on one axis, after the raw move.
 * @param targets The candidate positions on that axis.
 * @param threshold The snap distance.
 * @returns The shift that lines the nearest edge up exactly, or undefined when none is close enough.
 */
function nearestShift(points: readonly number[], targets: readonly number[], threshold: number): number | undefined {
  let best: number | undefined;
  for (const point of points)
    for (const target of targets) {
      const shift = target - point;
      if (Math.abs(shift) <= threshold && (best === undefined || Math.abs(shift) < Math.abs(best))) best = shift;
    }
  return best;
}

/**
 * @param value The value to bound.
 * @param low The smallest allowed value.
 * @param high The largest allowed value.
 * @returns The value bounded to the range.
 */
function bound(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

/**
 * Snaps a move to the candidates, then keeps the block inside the page.
 * @param options The block at its start, the raw move, the candidates, page, threshold and `disabled` (Alt).
 * @returns The move to apply and the guide lines to draw.
 */
export function snapMove(options: {
  readonly box: SnapBox;
  readonly delta: { readonly x: number; readonly y: number };
  readonly candidates: SnapCandidates;
  readonly page: SnapPage;
  readonly threshold: number;
  readonly disabled?: boolean;
}): SnapResult {
  const { box, delta, candidates, page, threshold, disabled } = options;
  const shiftX = disabled
    ? undefined
    : nearestShift(
        [box.left + delta.x, box.right + delta.x, (box.left + box.right) / 2 + delta.x],
        candidates.xs,
        threshold,
      );
  const ys = [box.top, box.bottom, ...(box.baseline === undefined ? [] : [box.baseline]), (box.top + box.bottom) / 2];
  const movedYs = ys.map((y) => y + delta.y);
  const shiftY = disabled ? undefined : nearestShift(movedYs, candidates.ys, threshold);
  const offset = {
    x: bound(delta.x + (shiftX ?? 0), -box.left, page.width - box.right),
    y: bound(delta.y + (shiftY ?? 0), -box.top, page.height - box.bottom),
  };
  /**
   * @param edges The dragged box positions after clamping.
   * @param shift The correction from snapping.
   * @param targets The possible guide positions.
   * @returns A guide position when the clamped box still aligns with it.
   */
  const lines = (edges: readonly number[], shift: number | undefined, targets: readonly number[]) =>
    shift === undefined
      ? undefined
      : targets.find((target) => edges.some((edge) => Math.abs(edge - target) < GUIDE_EPSILON));
  const movedX = [box.left + offset.x, box.right + offset.x, (box.left + box.right) / 2 + offset.x];
  const movedY = ys.map((y) => y + offset.y);
  const guideX = lines(movedX, shiftX, candidates.xs);
  const guideY = lines(movedY, shiftY, candidates.ys);
  return {
    offset,
    guides: { ...(guideX === undefined ? {} : { x: guideX }), ...(guideY === undefined ? {} : { y: guideY }) },
  };
}
