/**
 * Pure layout maths for formatting a paragraph without rewrapping it: where each visual line sits, how to align and
 * space the lines by moving them, and how much room a larger font size needs. Positions are PDF points, y up.
 */
import type { PageTextObject } from "./page-text";
import type { buildVisualLines } from "./text-lines-merge";

/** How the lines of a paragraph line up. */
export type ParagraphAlign = "left" | "center" | "right";

/** A move of one text fragment, in points (positive dy is up). */
export interface TextMove {
  readonly id: string;
  readonly dx: number;
  readonly dy: number;
}

/** One visual line with the measurements the planners need. */
export interface LayoutLine {
  /** The line's fragment ids, left to right (the marker's first). */
  readonly ids: readonly string[];
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly baseline: number;
  readonly fontSize: number;
  /** True when the line starts with a list marker. */
  readonly marker: boolean;
}

/** Line spacing and the extra room between items. */
export interface SpacingState {
  /** Baseline pitch over font size, or null when it differs between lines. */
  readonly lineSpacing: number | null;
  /** Extra points before each item after the first. */
  readonly before: number;
  /** Extra points after each item except the last. */
  readonly after: number;
}

/** Two edges closer than this (points) count as aligned. */
export const ALIGN_TOLERANCE = 1;
/** Line spacings closer than this count as equal. */
const SPACING_TOLERANCE = 0.03;
/** Where a line's baseline sits above its ink bounds' bottom, as a share of their height. */
const DESCENT_SHARE = 0.2;
/** A continuation hangs under its marker's text when it starts this many ems right of the marker. */
const HANGING_EM = 0.3;
/** Extra spacing is rounded to this many points. */
const EXTRA_STEP = 0.5;
/** Spacing ratios are rounded to this many hundredths. */
const RATIO_STEP = 100;

/**
 * Builds the layout lines of a paragraph.
 * @param rows The selected layout rows.
 * @param objects The page's text objects.
 * @returns The lines, top to bottom; lines whose fragments are missing are left out.
 */
export function layoutLines(
  rows: ReturnType<typeof buildVisualLines>,
  objects: readonly PageTextObject[],
): LayoutLine[] {
  const byId = new Map(objects.map((object) => [object.id, object]));
  return rows.flatMap((line) => {
    const parts = line.lineIds.flatMap((id) => byId.get(id) ?? []);
    if (!parts.length) return [];
    const body = parts.find((part) => part.id !== line.marker?.lineId) ?? parts[0]!;
    const bottom = Math.min(...parts.map((part) => part.bounds.y));
    const top = Math.max(...parts.map((part) => part.bounds.y + part.bounds.height));
    return [
      {
        ids: parts.map((part) => part.id),
        left: Math.min(...parts.map((part) => part.bounds.x)),
        right: Math.max(...parts.map((part) => part.bounds.x + part.bounds.width)),
        top,
        bottom,
        baseline: body.runs?.[0]?.baseline?.y ?? body.bounds.y + body.bounds.height * DESCENT_SHARE,
        fontSize: body.fontSize,
        marker: line.marker !== undefined,
      },
    ];
  });
}

/**
 * Groups lines into items: a bullet with its hanging continuation lines, or a lone line.
 * @param lines The lines, top to bottom.
 * @returns The items.
 */
export function groupItems(lines: readonly LayoutLine[]): LayoutLine[][] {
  const items: LayoutLine[][] = [];
  for (const line of lines) {
    const head = items.at(-1)?.[0];
    const hangs = head?.marker && !line.marker && line.left > head.left + HANGING_EM * head.fontSize;
    if (hangs) items.at(-1)!.push(line);
    else items.push([line]);
  }
  return items;
}

/**
 * @param item The item's lines.
 * @returns The item's left and right edges.
 */
function extent(item: readonly LayoutLine[]): { left: number; right: number } {
  return { left: Math.min(...item.map((l) => l.left)), right: Math.max(...item.map((l) => l.right)) };
}

/**
 * @param lines The paragraph's lines.
 * @returns The paragraph's left and right edges.
 */
function blockEdges(lines: readonly LayoutLine[]): { left: number; right: number } {
  return extent(lines);
}

/**
 * Reads the alignment the lines already have.
 * @param lines The paragraph's lines.
 * @returns The alignment every item shares, or null when they differ.
 */
export function detectAlignment(lines: readonly LayoutLine[]): ParagraphAlign | null {
  if (!lines.length) return null;
  const block = blockEdges(lines);
  const items = groupItems(lines).map(extent);
  const centre = (block.left + block.right) / 2;
  if (items.every((item) => Math.abs(item.left - block.left) <= ALIGN_TOLERANCE)) return "left";
  if (items.every((item) => Math.abs(item.right - block.right) <= ALIGN_TOLERANCE)) return "right";
  if (items.every((item) => Math.abs((item.left + item.right) / 2 - centre) <= ALIGN_TOLERANCE)) return "center";
  return null;
}

/**
 * Plans the horizontal moves that align each item inside the paragraph; fragments of one item move together so
 * markers keep their offset from the text.
 * @param lines The paragraph's lines.
 * @param align The alignment to apply.
 * @returns A move per fragment that has to shift.
 */
export function planAlignment(lines: readonly LayoutLine[], align: ParagraphAlign): TextMove[] {
  const block = blockEdges(lines);
  return groupItems(lines).flatMap((item) => {
    const { left, right } = extent(item);
    const dx =
      align === "left"
        ? block.left - left
        : align === "right"
          ? block.right - right
          : (block.left + block.right) / 2 - (left + right) / 2;
    return Math.abs(dx) < 1e-6 ? [] : item.flatMap((line) => line.ids.map((id) => ({ id, dx, dy: 0 })));
  });
}

/**
 * @param lines The paragraph's lines.
 * @returns For each line after the first: the baseline gap above it and whether it starts a new item.
 */
function gaps(lines: readonly LayoutLine[]): { gap: number; boundary: boolean; line: LayoutLine }[] {
  const starts = new Set(groupItems(lines).map((item) => item[0]));
  return lines.slice(1).map((line, index) => ({
    gap: lines[index]!.baseline - line.baseline,
    boundary: starts.has(line),
    line,
  }));
}

/**
 * @param values Numbers to compare.
 * @param tolerance How far they may differ.
 * @returns Their mean, or null when they are not all within the tolerance of it.
 */
function steady(values: readonly number[], tolerance: number): number | null {
  if (!values.length) return null;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return values.every((value) => Math.abs(value - mean) <= tolerance) ? mean : null;
}

/**
 * Reads the line spacing and the extra room between items from the lines.
 * @param lines The paragraph's lines.
 * @returns The spacing; extras are zero when they cannot be told from line spacing.
 */
export function detectSpacing(lines: readonly LayoutLine[]): SpacingState {
  const all = gaps(lines);
  const inside = all.filter(({ boundary }) => !boundary);
  const ratio = (g: { gap: number; line: LayoutLine }) => g.gap / g.line.fontSize;
  const base = steady((inside.length ? inside : all).map(ratio), SPACING_TOLERANCE);
  const lineSpacing = base === null ? null : Math.round(base * RATIO_STEP) / RATIO_STEP;
  if (lineSpacing === null || !inside.length) return { lineSpacing, before: 0, after: 0 };
  const extras = all.filter(({ boundary }) => boundary).map((g) => g.gap - lineSpacing * g.line.fontSize);
  const extra = steady(extras, EXTRA_STEP);
  return {
    lineSpacing,
    before: 0,
    after: extra === null ? 0 : Math.max(0, Math.round(extra / EXTRA_STEP) * EXTRA_STEP),
  };
}

/**
 * Plans the vertical moves for a spacing, keeping the first baseline fixed.
 * @param lines The paragraph's lines.
 * @param target The wanted spacing; a null line spacing keeps each line's own gap.
 * @param current The spacing the lines have now.
 * @returns A move per fragment that has to shift.
 */
export function planSpacing(lines: readonly LayoutLine[], target: SpacingState, current: SpacingState): TextMove[] {
  const extra = target.before + target.after;
  const kept = current.before + current.after;
  let baseline = lines[0]?.baseline ?? 0;
  const moves = gaps(lines).flatMap(({ gap, boundary, line }) => {
    const base = target.lineSpacing === null ? gap - (boundary ? kept : 0) : target.lineSpacing * line.fontSize;
    baseline -= base + (boundary ? extra : 0);
    const dy = baseline - line.baseline;
    return Math.abs(dy) < 1e-6 ? [] : line.ids.map((id) => ({ id, dx: 0, dy }));
  });
  return moves;
}

/** What growing the text does to the layout. */
export interface SizeGuard {
  /** Moves that push the lines below down just far enough that no line overlaps the next. */
  readonly moves: TextMove[];
  /** True when a line now runs past the paragraph's right edge. */
  readonly overflow: boolean;
}

/**
 * Works out the vertical room and the horizontal overrun a size change causes.
 * @param lines The paragraph's lines before the change.
 * @param ratios Each line's new size over its old size.
 * @param right The paragraph's right edge.
 * @returns The extra spacing needed and whether any line overflows.
 */
export function planSizeGuard(lines: readonly LayoutLine[], ratios: readonly number[], right: number): SizeGuard {
  let shift = 0;
  const moves: TextMove[] = [];
  lines.forEach((line, index) => {
    const ratio = ratios[index] ?? 1;
    const above = lines[index - 1];
    if (above) {
      const before = above.baseline - above.bottom + (line.top - line.baseline);
      const grown = (above.baseline - above.bottom) * (ratios[index - 1] ?? 1) + (line.top - line.baseline) * ratio;
      shift += Math.max(0, grown - Math.max(above.baseline - line.baseline, before));
    }
    if (shift > 0) line.ids.forEach((id) => moves.push({ id, dx: 0, dy: -shift }));
  });
  const overflow = lines.some(
    (line, index) => line.left + (line.right - line.left) * (ratios[index] ?? 1) > right + ALIGN_TOLERANCE,
  );
  return { moves, overflow };
}
