import { pdfRectToScreen, type PageFrame, type PageTextObject, type ScreenPoint } from "@pdf-editor/core";
import type { PdfRect } from "@pdf-editor/shared";

/** @param a The starting point. @param b The current point. @returns The rectangle between them. */
export function rectBetween(a: ScreenPoint, b: ScreenPoint): PdfRect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}

/** @param a The selection box. @param b A line's bounds. @returns Whether the boxes touch. */
function intersects(a: PdfRect, b: PdfRect): boolean {
  return a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height;
}

interface ScreenLine {
  readonly id: string;
  readonly bounds: PdfRect;
}

/** @param objects Page text. @param frame Page geometry. @returns Lines in on-screen reading order. */
export function readingOrder(objects: readonly PageTextObject[], frame: PageFrame): readonly ScreenLine[] {
  return objects
    .map(({ id, bounds }) => {
      const { left: x, top: y, width, height } = pdfRectToScreen(bounds, frame);
      return { id, bounds: { x, y, width, height } };
    })
    .sort((a, b) => a.bounds.y - b.bounds.y || a.bounds.x - b.bounds.x);
}

/** @param lines Ordered screen lines. @param rect The marquee. @returns The ids of every touched line. */
export function marqueeIds(lines: readonly ScreenLine[], rect: PdfRect): readonly string[] {
  return lines.filter(({ bounds }) => intersects(rect, bounds)).map(({ id }) => id);
}

/** @param ids Current selection. @param id Pressed line. @returns Selection with the line toggled. */
export function toggleId(ids: readonly string[], id: string): readonly string[] {
  return ids.includes(id) ? ids.filter((selected) => selected !== id) : [...ids, id];
}

/** @param lines Ordered screen lines. @param anchor Starting line. @param end Ending line. @returns The span. */
export function spanIds(lines: readonly ScreenLine[], anchor: string, end: string): readonly string[] {
  const first = lines.findIndex(({ id }) => id === anchor);
  const last = lines.findIndex(({ id }) => id === end);
  return first < 0 || last < 0 ? [] : lines.slice(Math.min(first, last), Math.max(first, last) + 1).map(({ id }) => id);
}

/** @param lines A nonempty set of lines. @returns The union of their PDF bounds. */
export function unionBounds(lines: readonly [PageTextObject, ...PageTextObject[]]): PdfRect {
  const left = Math.min(...lines.map(({ bounds }) => bounds.x));
  const bottom = Math.min(...lines.map(({ bounds }) => bounds.y));
  const right = Math.max(...lines.map(({ bounds }) => bounds.x + bounds.width));
  const top = Math.max(...lines.map(({ bounds }) => bounds.y + bounds.height));
  return { x: left, y: bottom, width: right - left, height: top - bottom };
}
