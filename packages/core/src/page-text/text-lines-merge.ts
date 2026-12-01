/**
 * Builds visual lines from the page's text fragments. A PDF text object is often only a piece of a line (LaTeX starts
 * a new one at every font switch), so fragments that share a baseline and sit close together are merged here before
 * any paragraph is looked for.
 */
import type { PageTextObject } from "./page-text";

/** Tolerances for building lines; distances are in ems (the larger font size of the fragments compared). */
export interface LineMergeOptions {
  /** Fragments whose baselines differ by at most this many ems share a line. */
  readonly baselineTolerance: number;
  /** Fragments on one baseline merge when the gap between them is at most this many ems. */
  readonly mergeGap: number;
  /** A lone marker glyph merges with the text right of it across a gap of up to this many ems. */
  readonly markerGap: number;
}

export const DEFAULT_LINE_MERGE_OPTIONS: LineMergeOptions = { baselineTolerance: 0.2, mergeGap: 1, markerGap: 3 };

/** Share of the font size between a baseline and the bottom of the bounds, when the baseline is unknown. */
const DESCENT_RATIO = 0.2;
/** Text taller than wide and this many ems tall reads sideways or upside down. */
const ROTATED_MIN_HEIGHT_EM = 2;
/** Runs whose baselines differ by more than this many ems sit on a slanted line. */
const SLANT_EM = 0.25;
/** Fewest letters for an all-capitals line to read as a heading. */
const CAPS_MIN_LETTERS = 4;
/** Longest all-capitals line, in characters, that reads as a heading. */
const CAPS_MAX_LENGTH = 40;
/** A marker glyph, or a dash, star or number followed by a space, starts a list item. */
const MARKER = /^\s*(?:[•◦▪‣∙·]|(?:[*–—-]|\d{1,3}[.)])(?=\s))/;
/** A fragment that is nothing but a marker. */
const LONE_MARKER = /^\s*(?:[•◦▪‣∙·*–—-]|\d{1,3}[.)])\s*$/;

/** One visual line: the fragments on a baseline, left to right, with what the grouping compares. */
export interface VisualLine {
  readonly fragments: readonly PageTextObject[];
  readonly baseline: number;
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly top: number;
  /** Font size of the fragment with the most text. */
  readonly em: number;
  /** The tallest fragment's height. */
  readonly height: number;
  /** Starts with a list marker. */
  readonly bullet: boolean;
  /** Id of the fragment that holds the marker. */
  readonly markerId?: string;
  /** Starts with a bold label such as "Languages:" followed by other text. */
  readonly labelled: boolean;
  /** Short and all capitals: a section heading. */
  readonly caps: boolean;
  readonly rotated: boolean;
  /** Index of the column the line sits in, left to right. */
  readonly column: number;
}

/**
 * Whether the fragment is drawn sideways, upside down or slanted.
 * @param object The fragment.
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
 * Finds the baseline of a fragment.
 * @param object The fragment.
 * @returns The baseline height in PDF space.
 */
function baselineOf(object: PageTextObject): number {
  return object.runs?.[0]?.baseline?.y ?? object.bounds.y + DESCENT_RATIO * object.fontSize;
}

/**
 * Whether a line's text is a short all-capitals heading.
 * @param text The line's text.
 * @returns True for text like "EDUCATION".
 */
function isCaps(text: string): boolean {
  const trimmed = text.trim();
  const letters = trimmed.replace(/[^\p{L}]/gu, "");
  return letters.length >= CAPS_MIN_LETTERS && trimmed.length <= CAPS_MAX_LENGTH && letters === letters.toUpperCase();
}

/**
 * Measures the fragments of one visual line.
 * @param fragments The fragments, left to right.
 * @param rotated Whether the line is rotated.
 * @returns The line, without its column.
 */
function measureLine(fragments: readonly PageTextObject[], rotated: boolean): Omit<VisualLine, "column"> {
  const first = fragments[0]!;
  const longest = fragments.reduce((best, f) => (f.text.length > best.text.length ? f : best), first);
  const text = fragments.map((f) => f.text).join(" ");
  const firstRun = first.runs?.[0];
  const marker = MARKER.test(first.text);
  return {
    fragments,
    baseline: baselineOf(first),
    left: first.bounds.x,
    right: Math.max(...fragments.map((f) => f.bounds.x + f.bounds.width)),
    bottom: Math.min(...fragments.map((f) => f.bounds.y)),
    top: Math.max(...fragments.map((f) => f.bounds.y + f.bounds.height)),
    em: longest.fontSize,
    height: Math.max(...fragments.map((f) => f.bounds.height)),
    bullet: marker,
    markerId: marker ? first.id : undefined,
    labelled: fragments.length > 1 && firstRun?.bold === true && /:\s*$/.test(first.text),
    caps: isCaps(text),
    rotated,
  };
}

/**
 * Merges one baseline's fragments into lines, left to right.
 * @param row The fragments sharing a baseline.
 * @param options The tolerances.
 * @returns The fragments of each resulting line.
 */
function chainRow(row: readonly PageTextObject[], options: LineMergeOptions): PageTextObject[][] {
  const lines: PageTextObject[][] = [];
  let right = -Infinity;
  for (const fragment of [...row].sort((a, b) => a.bounds.x - b.bounds.x)) {
    const current = lines.at(-1);
    const em = Math.max(fragment.fontSize, current?.at(-1)?.fontSize ?? 0);
    const loneMarker = current?.length === 1 && LONE_MARKER.test(current[0]!.text);
    const reach = (loneMarker ? options.markerGap : options.mergeGap) * em;
    if (current && fragment.bounds.x - right <= reach) {
      current.push(fragment);
      right = Math.max(right, fragment.bounds.x + fragment.bounds.width);
    } else {
      lines.push([fragment]);
      right = fragment.bounds.x + fragment.bounds.width;
    }
  }
  return lines;
}

/**
 * Splits upright fragments into rows that share a baseline.
 * @param fragments The upright fragments.
 * @param options The tolerances.
 * @returns The rows, highest first.
 */
function rowsOf(fragments: readonly PageTextObject[], options: LineMergeOptions): PageTextObject[][] {
  const sorted = [...fragments].sort((a, b) => baselineOf(b) - baselineOf(a));
  const rows: PageTextObject[][] = [];
  for (const fragment of sorted) {
    const row = rows.at(-1);
    const head = row?.[0];
    const em = Math.max(fragment.fontSize, head?.fontSize ?? 0);
    if (row && head && baselineOf(head) - baselineOf(fragment) <= options.baselineTolerance * em) row.push(fragment);
    else rows.push([fragment]);
  }
  return rows;
}

/**
 * Assigns columns: runs of lines whose horizontal extents overlap.
 * @param lines The lines, without columns.
 * @returns The lines with their column index.
 */
function assignColumns(lines: readonly Omit<VisualLine, "column">[]): VisualLine[] {
  const order = lines.map((_line, index) => index).sort((a, b) => lines[a]!.left - lines[b]!.left);
  const columns = new Array<number>(lines.length).fill(0);
  let column = -1;
  let right = -Infinity;
  for (const index of order) {
    const line = lines[index]!;
    if (line.left >= right) column++;
    columns[index] = column;
    right = line.left >= right ? line.right : Math.max(right, line.right);
  }
  return lines.map((line, index) => ({ ...line, column: columns[index]! }));
}

/**
 * Builds the visual lines of a page.
 * @param objects The page's text fragments.
 * @param options The tolerances; defaults to {@link DEFAULT_LINE_MERGE_OPTIONS}.
 * @returns One line per merged cluster (rotated fragments stay alone), sorted by baseline then left edge.
 */
export function buildVisualLines(
  objects: readonly PageTextObject[],
  options: LineMergeOptions = DEFAULT_LINE_MERGE_OPTIONS,
): VisualLine[] {
  const upright = objects.filter((object) => !isRotated(object));
  const sideways = objects.filter(isRotated).map((object) => measureLine([object], true));
  const merged = rowsOf(upright, options).flatMap((row) => chainRow(row, options));
  const lines = [...merged.map((fragments) => measureLine(fragments, false)), ...sideways];
  return assignColumns(lines).sort((a, b) => b.baseline - a.baseline || a.left - b.left);
}
