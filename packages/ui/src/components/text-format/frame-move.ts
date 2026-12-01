import type { ScreenPoint } from "@pdf-editor/core";

/** @param start The pointer-down point. @param current The current pointer point. @returns The pointer displacement. */
export function pointerDelta(start: ScreenPoint, current: ScreenPoint): ScreenPoint {
  return { x: current.x - start.x, y: current.y - start.y };
}

/**
 * Shrinks a frame's rectangle to the text it wraps, so the text (not its padding) is what snaps.
 * @param rect The frame bounds.
 * @param inset How far the frame extends beyond the text on every side.
 * @returns The text box.
 */
export function insetBox(
  rect: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
  inset: number,
): Pick<DOMRect, "left" | "right" | "top" | "bottom"> {
  return {
    left: rect.left + inset,
    right: rect.right - inset,
    top: rect.top + inset,
    bottom: rect.bottom - inset,
  };
}
