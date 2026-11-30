/**
 * Groups the page's text lines into paragraphs: blocks of lines that read as one piece of writing
 * (a wrapped description, a wrapped bullet) and should be framed and, later, edited together.
 */
import type { PdfPoint, PdfRect } from "@pdf-editor/shared";
import type { PageTextObject } from "./page-text";

/** A block of consecutive lines read as one paragraph. */
export interface PageTextParagraph {
  /** Stable while the first line keeps its id. */
  readonly id: string;
  /** The lines, top to bottom. */
  readonly lineIds: readonly string[];
  /** The union of the lines' bounds, in PDF space. */
  readonly bounds: PdfRect;
}

/** Tunable tolerances; all distances are in ems (the lines' font size) unless noted. */
export interface ParagraphOptions {
  /** Font sizes closer than this (points) count as the same size. */
  readonly sizeTolerance: number;
  /** How far a line's left edge may sit from the previous line's left edge. */
  readonly leftTolerance: number;
  /** How far a hanging-indent continuation may sit right of its bullet line's left edge. */
  readonly hangingIndent: number;
  /** The largest baseline gap, as a multiple of the previous line's height. */
  readonly maxGapOfHeight: number;
  /** The smallest baseline gap; closer lines share a baseline and are separate blocks. */
  readonly minGap: number;
  /** A line is full when its right edge is within this share of the column width from the column's edge. */
  readonly fullShare: number;
}

export const DEFAULT_PARAGRAPH_OPTIONS: ParagraphOptions = {
  sizeTolerance: 0.5,
  leftTolerance: 1,
  hangingIndent: 3,
  maxGapOfHeight: 1.4,
  minGap: 0.5,
  fullShare: 0.15,
};

/** Share of the font size between a line's baseline and the bottom of its bounds, when unknown. */
const DESCENT_RATIO = 0.2;
/** Text taller than wide and this many ems tall reads sideways or upside down. */
const ROTATED_MIN_HEIGHT_EM = 2;
/** Runs whose baselines differ by more than this many ems sit on a slanted line. */
const SLANT_EM = 0.25;
/** A marker glyph, or a dash, star or number that is followed by a space, starts a list item. */
const MARKER = /^\s*(?:[•◦▪‣∙·]|(?:[*–—-]|\d{1,3}[.)])(?=\s))/;

/** A line with the measurements the grouping compares. */
interface Measured {
  readonly object: PageTextObject;
  readonly baseline: number;
  readonly left: number;
  readonly right: number;
  readonly bullet: boolean;
  readonly boldLabel: boolean;
  readonly rotated: boolean;
  /** Index of the column the line sits in, left to right. */
  readonly column: number;
  /** Right edge of that column. */
  readonly columnRight: number;
  readonly columnLeft: number;
}

/** A paragraph being built. */
interface Open {
  readonly lines: Measured[];
}

/**
 * Whether the line is drawn sideways, upside down or slanted.
 * @param object The line.
 * @returns True when its text does not run left to right on a level baseline.
 */
function isRotated(object: PageTextObject): boolean {
  const { bounds, fontSize } = object;
  if (bounds.height > bounds.width && bounds.height > ROTATED_MIN_HEIGHT_EM * fontSize && object.text.length > 1) {
    return true;
  }
  const ys = (object.runs ?? []).flatMap((run) => (run.baseline ? [run.baseline.y] : []));
  return ys.length > 1 && Math.max(...ys) - Math.min(...ys) > SLANT_EM * fontSize;
}

/**
 * Finds the baseline of a line.
 * @param object The line.
 * @returns The baseline height in PDF space.
 */
function baselineOf(object: PageTextObject): number {
  return object.runs?.[0]?.baseline?.y ?? object.bounds.y + DESCENT_RATIO * object.fontSize;
}

/**
 * Finds the columns of the page: runs of lines whose horizontal extents overlap.
 * @param lines The upright lines.
 * @returns For each line id, its column's index and left and right edges.
 */
function columnsOf(lines: readonly PageTextObject[]) {
  const byLeft = [...lines].sort((a, b) => a.bounds.x - b.bounds.x);
  const found = new Map<string, { column: number; left: number; right: number }>();
  let members: PageTextObject[] = [];
  let right = -Infinity;
  let column = -1;
  /** @returns Nothing; records the finished column's edges. */
  const close = () => {
    const left = Math.min(...members.map((line) => line.bounds.x));
    for (const line of members) found.set(line.id, { column, left, right });
  };
  for (const line of byLeft) {
    if (line.bounds.x >= right) {
      if (members.length) close();
      members = [];
      column++;
      right = -Infinity;
    }
    members.push(line);
    right = Math.max(right, line.bounds.x + line.bounds.width);
  }
  if (members.length) close();
  return found;
}

/**
 * Measures a line.
 * @param object The line.
 * @param edges Its column's index and edges.
 * @returns The line with what the grouping compares.
 */
function measure(object: PageTextObject, edges: { column: number; left: number; right: number }): Measured {
  const first = object.runs?.[0];
  return {
    object,
    baseline: baselineOf(object),
    left: object.bounds.x,
    right: object.bounds.x + object.bounds.width,
    bullet: MARKER.test(object.text),
    boldLabel: first !== undefined && first.bold && !object.style.bold,
    rotated: isRotated(object),
    column: edges.column,
    columnLeft: edges.left,
    columnRight: edges.right,
  };
}

/**
 * Whether two lines are set in the same face, size and colour.
 * @param a The first line.
 * @param b The second line.
 * @param options The tolerances.
 * @returns True when they look alike.
 */
function sameLook(a: PageTextObject, b: PageTextObject, options: ParagraphOptions): boolean {
  return (
    Math.abs(a.fontSize - b.fontSize) <= options.sizeTolerance &&
    a.color.r === b.color.r &&
    a.color.g === b.color.g &&
    a.color.b === b.color.b &&
    a.style.family === b.style.family &&
    a.style.bold === b.style.bold &&
    a.style.italic === b.style.italic
  );
}

/**
 * Whether the line b continues the paragraph that ends with line a.
 * @param open The paragraph so far.
 * @param b The candidate next line.
 * @param options The tolerances.
 * @returns True when b reads as the next line of the paragraph.
 */
function continues(open: Open, b: Measured, options: ParagraphOptions): boolean {
  const a = open.lines.at(-1)!;
  const first = open.lines[0]!;
  const em = a.object.fontSize;
  const gap = a.baseline - b.baseline;
  const labelList = a.boldLabel && b.boldLabel;
  if (a.rotated || b.rotated || b.bullet || (b.boldLabel && !labelList) || a.column !== b.column) return false;
  if (!sameLook(a.object, b.object, options)) return false;
  if (gap < options.minGap * em || gap > options.maxGapOfHeight * a.object.bounds.height) return false;
  const hanging =
    open.lines.length === 1 && first.bullet && b.left > first.left && b.left - first.left <= options.hangingIndent * em;
  if (!hanging && Math.abs(b.left - a.left) > options.leftTolerance * em) return false;
  if (labelList) return true;
  return a.right >= a.columnRight - options.fullShare * (a.columnRight - a.columnLeft);
}

/**
 * Builds the paragraph record for a run of lines.
 * @param lines The measured lines, top to bottom.
 * @returns The paragraph.
 */
function toParagraph(lines: readonly Measured[]): PageTextParagraph {
  const left = Math.min(...lines.map((line) => line.object.bounds.x));
  const bottom = Math.min(...lines.map((line) => line.object.bounds.y));
  const top = Math.max(...lines.map((line) => line.object.bounds.y + line.object.bounds.height));
  const right = Math.max(...lines.map((line) => line.right));
  return {
    id: `para:${lines[0]!.object.id}`,
    lineIds: lines.map((line) => line.object.id),
    bounds: { x: left, y: bottom, width: right - left, height: top - bottom },
  };
}

/**
 * Sweeps the lines top to bottom, attaching each to the open paragraph it continues.
 * @param lines The measured lines, sorted by baseline (highest first) then left edge.
 * @param options The tolerances.
 * @returns Every paragraph's lines, in the order they were opened.
 */
function sweep(lines: readonly Measured[], options: ParagraphOptions): Measured[][] {
  const all: Open[] = [];
  let window: Open[] = [];
  for (const line of lines) {
    window = window.filter((open) => {
      const last = open.lines.at(-1)!;
      return last.baseline - line.baseline <= options.maxGapOfHeight * last.object.bounds.height;
    });
    const target = window
      .filter((open) => continues(open, line, options))
      .reduce<Open | undefined>(
        (best, open) => (!best || open.lines.at(-1)!.baseline < best.lines.at(-1)!.baseline ? open : best),
        undefined,
      );
    if (target) {
      target.lines.push(line);
      continue;
    }
    const fresh: Open = { lines: [line] };
    all.push(fresh);
    window.push(fresh);
  }
  return all.map((open) => open.lines);
}

/**
 * Groups a page's lines into paragraphs, in reading order: columns left to right, then top to bottom.
 * Runs in O(n log n): a sort and one sweep that only compares against paragraphs within a line gap.
 * @param lines The page's text lines.
 * @param options Tolerances; defaults to {@link DEFAULT_PARAGRAPH_OPTIONS}.
 * @returns One paragraph per block; every line is in exactly one.
 */
export function groupParagraphs(
  lines: readonly PageTextObject[],
  options: ParagraphOptions = DEFAULT_PARAGRAPH_OPTIONS,
): readonly PageTextParagraph[] {
  const columns = columnsOf(lines);
  const measured = lines
    .map((line) => measure(line, columns.get(line.id)!))
    .sort((a, b) => b.baseline - a.baseline || a.left - b.left);
  return sweep(measured, options)
    .sort((a, b) => a[0]!.column - b[0]!.column || b[0]!.baseline - a[0]!.baseline)
    .map(toParagraph);
}

/**
 * Finds the line of a paragraph under a point, or the nearest one above or below it.
 * @param lines The page's lines.
 * @param paragraph The paragraph.
 * @param point The point in PDF space.
 * @returns The nearest line by vertical distance (so a point in a gap still finds one), or undefined when the
 * paragraph has none.
 */
export function lineAtPoint(
  lines: readonly PageTextObject[],
  paragraph: PageTextParagraph,
  point: PdfPoint,
): PageTextObject | undefined {
  const members = lines.filter((line) => paragraph.lineIds.includes(line.id));
  const distance = (line: PageTextObject) => Math.abs(point.y - (line.bounds.y + line.bounds.height / 2));
  return members.reduce<PageTextObject | undefined>(
    (best, line) => (!best || distance(line) < distance(best) ? line : best),
    undefined,
  );
}
