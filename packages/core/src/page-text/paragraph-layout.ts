/** Where a paragraph's lines sit on the page, measured from the lines it was grouped from. */
import { TEXT_RUN_LINE_HEIGHT, type PageTextObject, type TextRun, type TextRunLineLayout } from "./page-text";
import { joinLineRuns, wrapParagraph, type MeasureRun } from "./wrap-paragraph";

/** The geometry a paragraph is written back with, in PDF space (y grows upward). */
export interface ParagraphLayout {
  /** Where the first line's text starts. */
  readonly firstLeft: number;
  /** Where every later line starts (right of `firstLeft` for a hanging bullet). */
  readonly restLeft: number;
  /** The right edge of the text column: lines wrap before it. */
  readonly right: number;
  /** The first line's baseline. */
  readonly baseline: number;
  /** The distance between baselines. */
  readonly pitch: number;
}

/** Share of the font size between a baseline and the bottom of a line's bounds when unknown. */
const DESCENT_RATIO = 0.2;

/**
 * @param line A line.
 * @returns Its baseline height.
 */
function baselineOf(line: PageTextObject): number {
  return line.runs?.[0]?.baseline?.y ?? line.bounds.y + line.fontSize * DESCENT_RATIO;
}

/**
 * @param line A line.
 * @returns Where its text starts along the baseline.
 */
function startOf(line: PageTextObject): number {
  return line.runs?.[0]?.baseline?.x ?? line.bounds.x;
}

/**
 * @param values Numbers.
 * @returns Their median, or 0 for none.
 */
function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (!sorted.length) return 0;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/**
 * Reads the layout of a paragraph from its original lines.
 * @param lines The lines, top to bottom.
 * @returns The first and continuation left edges, the right edge, the first baseline and the line pitch.
 */
export function paragraphLayoutOf(lines: readonly PageTextObject[]): ParagraphLayout {
  const first = lines[0]!;
  const baselines = lines.map(baselineOf);
  const steps = baselines.slice(1).map((value, index) => baselines[index]! - value);
  const firstLeft = startOf(first);
  const rest = lines.slice(1).map(startOf);
  return {
    firstLeft,
    restLeft: rest.length ? median(rest) : firstLeft,
    right: Math.max(...lines.map(({ bounds }) => bounds.x + bounds.width)),
    baseline: baselines[0]!,
    pitch: steps.length ? median(steps) : first.fontSize * TEXT_RUN_LINE_HEIGHT,
  };
}

/**
 * @param line A line.
 * @returns Its runs, or one run from its text and style when the engine gave none.
 */
function runsOf(line: PageTextObject): readonly TextRun[] {
  if (line.runs?.length) return line.runs;
  const family = line.style.family === "serif" ? "Times" : line.style.family === "mono" ? "Courier" : "Helvetica";
  const { fontSize, color, style, text } = line;
  return [{ text, fontFamily: family, fontSize, color, bold: style.bold, italic: style.italic, underline: false }];
}

/**
 * The paragraph's text as one soft-wrapped flow.
 * @param lines The lines, top to bottom.
 * @returns Their runs joined by {@link joinLineRuns}.
 */
export function paragraphRuns(lines: readonly PageTextObject[]): TextRun[] {
  return joinLineRuns(lines.map(runsOf));
}

/**
 * Wraps a paragraph to its layout and gives each line its baseline origin.
 * @param runs The paragraph's runs as one flow.
 * @param layout Where the paragraph sits.
 * @param measure Measures a run, or returns null when it cannot.
 * @returns The lines, the first at the first baseline and the rest one pitch apart; null on a failed measure.
 */
export function layoutParagraph(
  runs: readonly TextRun[],
  layout: ParagraphLayout,
  measure: MeasureRun,
): TextRunLineLayout[] | null {
  const geometry = { firstWidth: layout.right - layout.firstLeft, restWidth: layout.right - layout.restLeft };
  const lines = wrapParagraph(runs, geometry, measure);
  if (!lines) return null;
  return lines.map((line, index) => ({
    runs: line,
    origin: { x: index ? layout.restLeft : layout.firstLeft, y: layout.baseline - index * layout.pitch },
  }));
}
