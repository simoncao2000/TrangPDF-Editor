/** Breathing room kept between the edited line and the format strip or screen edge. */
export const REVEAL_MARGIN_PX = 12;

/**
 * Finds how far to scroll the page so a line sits fully inside the visible band.
 * @param line The line's top and bottom in viewport pixels.
 * @param band The visible band's top and bottom in viewport pixels.
 * @returns Pixels to scroll down (positive) or up (negative); zero when already visible.
 */
export function revealDelta(
  line: { readonly top: number; readonly bottom: number },
  band: { readonly top: number; readonly bottom: number },
): number {
  const above = line.top - (band.top + REVEAL_MARGIN_PX);
  const below = line.bottom - (band.bottom - REVEAL_MARGIN_PX);
  if (below > 0) return Math.min(below, Math.max(above, 0));
  return Math.min(above, 0);
}

/** A rectangle in viewport pixels. */
export interface RectLike {
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Picks the format strip among candidates: visible, starting below the line's top, and nearest to it.
 * @param rects Bounding rectangles of every candidate strip.
 * @param lineTop The edited line's top in viewport pixels.
 * @returns The chosen rectangle's top, or undefined when none qualifies.
 */
export function pickStripTop(rects: readonly RectLike[], lineTop: number): number | undefined {
  const tops = rects
    .filter((rect) => rect.width > 0 && rect.height > 0 && rect.top > 0 && rect.top > lineTop)
    .map((rect) => rect.top);
  return tops.length ? Math.min(...tops) : undefined;
}

/**
 * Collects rectangles of strips that are rendered and not inside an inert or hidden subtree.
 * @returns Bounding rectangles of the live candidates.
 */
function liveStripRects(): RectLike[] {
  return [...document.querySelectorAll<HTMLElement>("[data-text-style-controls]")]
    .filter((el) => !el.closest("[inert], [hidden], [aria-hidden='true']"))
    .map((el) => el.getBoundingClientRect());
}

/**
 * Finds the nearest ancestor that scrolls vertically.
 * @param element The starting element.
 * @returns The scroll container, or null when the document scrolls.
 */
export function scrollParentOf(element: Element): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

/**
 * Scrolls the page so the edited line stays above the format strip and keyboard.
 * @param root The editable line.
 * @returns Nothing.
 */
export function revealEditedLine(root: HTMLElement): void {
  const viewport = window.visualViewport;
  const line = root.getBoundingClientRect();
  const stripTop = pickStripTop(liveStripRects(), line.top);
  const bottom = Math.min(stripTop ?? Infinity, viewport ? viewport.offsetTop + viewport.height : innerHeight);
  const delta = revealDelta(line, { top: viewport?.offsetTop ?? 0, bottom });
  if (delta) scrollParentOf(root)?.scrollBy({ top: delta });
}
