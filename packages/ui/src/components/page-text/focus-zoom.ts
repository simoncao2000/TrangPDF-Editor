/** Smallest computed font size, in CSS pixels, that iOS Safari focuses without zooming the page. */
export const FOCUS_ZOOM_MIN_PX = 16;

/** Media query that matches touch-first devices, where focus auto-zoom happens. */
export const TOUCH_POINTER_QUERY = "(pointer: coarse)";

/**
 * Finds how much to inflate an editable so its computed font size stays at the focus-zoom floor.
 * @param fontPx The on-screen font size in CSS pixels.
 * @param enabled Whether the device auto-zooms on focus.
 * @returns A factor of at least one; the editable is scaled back by its inverse.
 */
export function focusZoomFactor(fontPx: number, enabled: boolean): number {
  if (!enabled || !(fontPx > 0)) return 1;
  return Math.max(1, FOCUS_ZOOM_MIN_PX / fontPx);
}
