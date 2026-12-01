import type { ScreenPoint } from "@pdf-editor/core";

/** How far inside the frame line a press still counts as on its border, for mouse and pen (CSS pixels). */
const BAND = 5;
/** The same for touch, which is less precise. */
const TOUCH_BAND = 9;
/** The band never takes more than this share of the frame's shorter side, so small frames stay editable. */
const MAX_BAND_SHARE = 0.25;

/**
 * Tests whether a press lands on the border band just inside a frame: it selects the paragraph instead of
 * editing the line under the pointer.
 * @param box The frame's viewport bounds.
 * @param point The pointer in viewport coordinates.
 * @param pointerType The pointer device.
 * @returns True when the point is inside the frame and within the band of one of its edges.
 */
export function onFrameBand(
  box: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
  point: ScreenPoint,
  pointerType: string,
): boolean {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const band = Math.min(pointerType === "touch" ? TOUCH_BAND : BAND, MAX_BAND_SHARE * Math.min(width, height));
  const inside = point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
  if (!inside) return false;
  return (
    point.x - box.left <= band ||
    box.right - point.x <= band ||
    point.y - box.top <= band ||
    box.bottom - point.y <= band
  );
}
