/**
 * Groups the page's text into paragraphs: blocks of visual lines that read as one piece of writing (a wrapped
 * description, a list of bullets, a stack of labelled lines) and are framed and edited together. Text fragments are
 * first merged into visual lines (see {@link buildVisualLines}), then lines are stacked into blocks.
 */
import type { PdfPoint, PdfRect } from "@pdf-editor/shared";
import type { PageTextObject } from "./page-text";
import {
  buildVisualLines,
  DEFAULT_LINE_MERGE_OPTIONS,
  type LineMergeOptions,
  type VisualLine,
} from "./text-lines-merge";

/** One visual line of a paragraph. */
export interface PageTextParagraphLine {
  /** The line's fragment ids, left to right. */
  readonly lineIds: readonly string[];
  /** The union of the fragments' bounds, in PDF space. */
  readonly bounds: PdfRect;
  /** True when the text breaks here for good; false when the line only wraps into the next. */
  readonly hardBreakAfter: boolean;
  /** The fragment holding this line's list marker, when it starts a list item. */
  readonly marker?: { readonly lineId: string };
}

/** A block of consecutive lines read as one paragraph. */
export interface PageTextParagraph {
  /** Stable while the first fragment keeps its id. */
  readonly id: string;
  /** Every fragment of every line, in reading order. */
  readonly lineIds: readonly string[];
  /** The union of the lines' bounds, in PDF space. */
  readonly bounds: PdfRect;
  /** The visual lines, top to bottom. */
  readonly lines: readonly PageTextParagraphLine[];
}

/** Tunable tolerances; distances are in ems (the lines' font size) unless noted. */
export interface ParagraphOptions extends LineMergeOptions {
  /** Lines whose font sizes differ by more than this ratio (larger over smaller) never join. */
  readonly sizeRatio: number;
  /** How far a line's left edge may sit from the previous line's left edge, or from a bullet's marker. */
  readonly leftTolerance: number;
  /** How far a hanging-indent continuation may sit right of its bullet's marker. */
  readonly hangingIndent: number;
  /** The largest baseline gap, as a multiple of the previous line's height. */
  readonly maxGapOfHeight: number;
  /** The smallest baseline gap; closer lines share a baseline and are separate blocks. */
  readonly minGap: number;
  /** A line is full when its right edge is within this share of the block width from the block's right. */
  readonly fullShare: number;
}

export const DEFAULT_PARAGRAPH_OPTIONS: ParagraphOptions = {
  ...DEFAULT_LINE_MERGE_OPTIONS,
  sizeRatio: 1.15,
  leftTolerance: 1,
  hangingIndent: 3,
  maxGapOfHeight: 1.6,
  minGap: 0.5,
  fullShare: 0.15,
};

/** A hanging continuation must sit at least this many ems right of its marker. */
const HANGING_MIN_EM = 0.3;

/** A paragraph being built. */
interface Open {
  readonly lines: VisualLine[];
  /** Left edge of the latest list marker in the block. */
  markerLeft?: number;
}

/**
 * Whether a plain line hangs under the block's latest bullet or lines up with the previous line.
 * @param open The block so far.
 * @param b The candidate plain line.
 * @param options The tolerances.
 * @returns True when b continues the bullet's text.
 */
function continuesBullet(open: Open, b: VisualLine, options: ParagraphOptions): boolean {
  const a = open.lines.at(-1)!;
  const em = Math.max(a.em, b.em);
  const indent = b.left - open.markerLeft!;
  if (indent > HANGING_MIN_EM * em && indent <= options.hangingIndent * em) return true;
  return !a.bullet && Math.abs(b.left - a.left) <= options.leftTolerance * em;
}

/**
 * Whether the line b continues the block that ends with the last line of `open`.
 * @param open The block so far.
 * @param b The candidate next line.
 * @param options The tolerances.
 * @returns True when b reads as the next line of the block.
 */
function continues(open: Open, b: VisualLine, options: ParagraphOptions): boolean {
  const a = open.lines.at(-1)!;
  const em = Math.max(a.em, b.em);
  if (a.rotated || b.rotated || a.column !== b.column || a.caps !== b.caps) return false;
  if (em / Math.min(a.em, b.em) > options.sizeRatio) return false;
  const gap = a.baseline - b.baseline;
  if (gap < options.minGap * em || gap > options.maxGapOfHeight * a.height) return false;
  if (b.bullet) {
    return open.markerLeft !== undefined && Math.abs(b.left - open.markerLeft) <= options.leftTolerance * em;
  }
  if (open.markerLeft !== undefined) return continuesBullet(open, b, options);
  return Math.abs(b.left - a.left) <= options.leftTolerance * em;
}

/**
 * Whether the line breaks for good before the next one.
 * @param line The line.
 * @param next The next line of the block, if any.
 * @param block The block's left and right edges.
 * @param options The tolerances.
 * @returns False only when the text wraps from this line into the next.
 */
function hardBreakAfter(
  line: VisualLine,
  next: VisualLine | undefined,
  block: { readonly left: number; readonly right: number },
  options: ParagraphOptions,
): boolean {
  if (!next || next.bullet || next.labelled) return true;
  const em = Math.max(line.em, next.em);
  const hanging = line.bullet && next.left > line.left;
  if (!hanging && Math.abs(next.left - line.left) > options.leftTolerance * em) return true;
  return line.right < block.right - options.fullShare * (block.right - block.left);
}

/**
 * Builds the paragraph record for a block of lines.
 * @param lines The block's lines, top to bottom.
 * @param options The tolerances.
 * @returns The paragraph.
 */
function toParagraph(lines: readonly VisualLine[], options: ParagraphOptions): PageTextParagraph {
  const left = Math.min(...lines.map((line) => line.left));
  const right = Math.max(...lines.map((line) => line.right));
  const bottom = Math.min(...lines.map((line) => line.bottom));
  const top = Math.max(...lines.map((line) => line.top));
  const rows = lines.map((line, index) => ({
    lineIds: line.fragments.map((fragment) => fragment.id),
    bounds: { x: line.left, y: line.bottom, width: line.right - line.left, height: line.top - line.bottom },
    hardBreakAfter: hardBreakAfter(line, lines[index + 1], { left, right }, options),
    ...(line.markerId === undefined ? {} : { marker: { lineId: line.markerId } }),
  }));
  return {
    id: `para:${lines[0]!.fragments[0]!.id}`,
    lineIds: rows.flatMap((row) => row.lineIds),
    bounds: { x: left, y: bottom, width: right - left, height: top - bottom },
    lines: rows,
  };
}

/**
 * Sweeps the lines top to bottom, attaching each to the open block it continues.
 * @param lines The visual lines, sorted by baseline (highest first) then left edge.
 * @param options The tolerances.
 * @returns Every block's lines, in the order the blocks were opened.
 */
function sweep(lines: readonly VisualLine[], options: ParagraphOptions): VisualLine[][] {
  const all: Open[] = [];
  let window: Open[] = [];
  for (const line of lines) {
    window = window.filter((open) => {
      const last = open.lines.at(-1)!;
      return last.baseline - line.baseline <= options.maxGapOfHeight * last.height;
    });
    const target = window
      .filter((open) => continues(open, line, options))
      .reduce<Open | undefined>(
        (best, open) => (!best || open.lines.at(-1)!.baseline < best.lines.at(-1)!.baseline ? open : best),
        undefined,
      );
    const open = target ?? { lines: [] };
    open.lines.push(line);
    if (line.bullet) open.markerLeft = line.left;
    if (!target) {
      all.push(open);
      window.push(open);
    }
  }
  return all.map((open) => open.lines);
}

/**
 * Groups a page's text fragments into paragraphs, in reading order: columns left to right, then top to bottom.
 * Runs in O(n log n): sorts, then one sweep that only compares against blocks within a line gap.
 * @param lines The page's text fragments (the engine's text objects).
 * @param options Tolerances; defaults to {@link DEFAULT_PARAGRAPH_OPTIONS}.
 * @returns One paragraph per block; every fragment is in exactly one.
 */
export function groupParagraphs(
  lines: readonly PageTextObject[],
  options: ParagraphOptions = DEFAULT_PARAGRAPH_OPTIONS,
): readonly PageTextParagraph[] {
  return sweep(buildVisualLines(lines, options), options)
    .sort((a, b) => a[0]!.column - b[0]!.column || b[0]!.baseline - a[0]!.baseline)
    .map((block) => toParagraph(block, options));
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
