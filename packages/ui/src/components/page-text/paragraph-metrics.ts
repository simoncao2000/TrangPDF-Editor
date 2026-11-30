import type { PageTextObject, ParagraphLayout, TextRun } from "@pdf-editor/core";
import type { PdfRect } from "@pdf-editor/shared";
import { FAMILIES, type RunStyle } from "../text-format/text-runs";

/** Share of the em above and below the baseline when the browser cannot report font metrics. */
const FALLBACK_ASCENT = 0.8;
const FALLBACK_DESCENT = 0.2;
const REGULAR_WEIGHT = 400;
const BOLD_WEIGHT = 700;

/**
 * The page-space area a paragraph's lines cover, from its left edge to its right edge.
 * @param lines The paragraph's lines.
 * @param layout The paragraph's layout.
 * @returns The rectangle in PDF space.
 */
export function paragraphArea(lines: readonly PageTextObject[], layout: ParagraphLayout): PdfRect {
  const left = Math.min(layout.firstLeft, layout.restLeft);
  const bottom = Math.min(...lines.map(({ bounds }) => bounds.y));
  const top = Math.max(...lines.map(({ bounds }) => bounds.y + bounds.height));
  return { x: left, y: bottom, width: layout.right - left, height: top - bottom };
}

/**
 * Builds the canvas font shorthand for a run at the current zoom.
 * @param run The run.
 * @param scale Screen pixels per point.
 * @param fallback The family when the run names none.
 * @param faceId Resolves a PDF font id to its browser face id.
 * @returns A CSS font shorthand.
 */
export function runFont(
  run: TextRun,
  scale: number,
  fallback: RunStyle["fontFamily"],
  faceId: (id: string) => string,
): string {
  const id = run.font?.kind === "embedded" && run.font.documentFontId;
  const face = id ? `pdf-face-${faceId(id)}, ` : "";
  const family = FAMILIES[run.fontFamily ?? fallback].css;
  return `${run.italic ? "italic" : "normal"} ${run.bold ? BOLD_WEIGHT : REGULAR_WEIGHT} ${run.fontSize * scale}px ${face}${family}`;
}

/**
 * The widest word of the paragraph in its own face: the narrowest the text may be wrapped.
 * @param ctx A canvas context.
 * @param runs The paragraph's runs.
 * @param fontOf Builds a run's canvas font.
 * @returns The width in screen pixels.
 */
export function longestWord(
  ctx: CanvasRenderingContext2D,
  runs: readonly TextRun[],
  fontOf: (run: TextRun) => string,
): number {
  let widest = 0;
  for (const run of runs) {
    ctx.font = fontOf(run);
    for (const word of run.text.split(/\s+/)) widest = Math.max(widest, ctx.measureText(word).width);
  }
  return widest;
}

/**
 * Where the baseline sits inside a line box of a given height, as the browser centres the glyphs.
 * @param ctx A canvas context.
 * @param font The first run's canvas font.
 * @param lineHeight The line box height in pixels.
 * @param size The font size in pixels.
 * @returns The distance from the top of the line box to the baseline.
 */
export function baselineInLine(ctx: CanvasRenderingContext2D, font: string, lineHeight: number, size: number): number {
  ctx.font = font;
  const metrics = ctx.measureText("x");
  const ascent = metrics.fontBoundingBoxAscent ?? size * FALLBACK_ASCENT;
  const descent = metrics.fontBoundingBoxDescent ?? size * FALLBACK_DESCENT;
  return (lineHeight - (ascent + descent)) / 2 + ascent;
}
