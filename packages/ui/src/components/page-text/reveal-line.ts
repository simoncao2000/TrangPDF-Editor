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
  const strip = document.querySelector("[data-text-style-controls]")?.getBoundingClientRect();
  const bottom = Math.min(strip?.top ?? Infinity, viewport ? viewport.offsetTop + viewport.height : innerHeight);
  const line = root.getBoundingClientRect();
  const delta = revealDelta(line, { top: viewport?.offsetTop ?? 0, bottom });
  if (delta) scrollParentOf(root)?.scrollBy({ top: delta });
}
