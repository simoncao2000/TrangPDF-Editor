/**
 * Builds visual lines from the page's text fragments. A PDF text object is often only a piece of a line (LaTeX starts
 * a new one at every font switch), so fragments that share a baseline and sit close together are merged here before
 * any paragraph is looked for.
 */
import type { PageTextObject } from "./page-text";

/** Tolerances for building lines; distances are in ems (the larger font size of the fragments compared). */
interface LineMergeOptions {
  /** Fragments whose baselines differ by at most this many ems share a line. */
  readonly baselineTolerance: number;
  /** Fragments on one baseline merge when the gap between them is at most this many ems. */
  readonly mergeGap: number;
  /** A lone marker glyph merges with the text right of it across a gap of up to this many ems. */
  readonly markerGap: number;
}

const DEFAULT_LINE_MERGE_OPTIONS: LineMergeOptions = { baselineTolerance: 0.2, mergeGap: 1, markerGap: 3 };

/** Share of the font size between a baseline and the bottom of the bounds, when the baseline is unknown. */
const DESCENT_RATIO = 0.2;
/** A marker glyph, or a dash, star or number followed by a space, starts a list item. */
const MARKER = /^\s*(?:[•◦▪‣∙·]|(?:[*–—-]|\d{1,3}[.)])(?=\s))/;
/** A fragment that is nothing but a marker. */
const LONE_MARKER = /^\s*(?:[•◦▪‣∙·*–—-]|\d{1,3}[.)])\s*$/;

/** The selected fragments on one visual line, left to right. */
interface VisualLine {
  readonly lineIds: readonly string[];
  readonly marker?: { readonly lineId: string };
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
 * Builds layout rows from the selected text fragments.
 * @param objects The selected fragments.
 * @returns Rows in baseline order, each with its selected fragments and optional list marker.
 */
export function buildVisualLines(objects: readonly PageTextObject[]): VisualLine[] {
  const options = DEFAULT_LINE_MERGE_OPTIONS;
  return rowsOf(objects, options).flatMap((row) =>
    chainRow(row, options).map((fragments) => {
      const first = fragments[0];
      return {
        lineIds: fragments.map(({ id }) => id),
        marker: first && MARKER.test(first.text) ? { lineId: first.id } : undefined,
      };
    }),
  );
}
