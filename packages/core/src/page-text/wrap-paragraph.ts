/**
 * Greedy line wrapping of styled runs, so a paragraph can be rewritten after an edit. Widths come from a
 * callback, so the wrapping is testable without PDFium; the engine supplies real font metrics.
 */
import { sameRunStyle, textRunFont, type TextRun } from "./page-text";

/** How wide each line may be, in the units the measure callback returns (PDF points). */
export interface WrapGeometry {
  readonly firstWidth: number;
  /** The width of every line after the first (smaller than `firstWidth` for a hanging indent). */
  readonly restWidth: number;
}

/** Returns a run's advance along its baseline, or null when it cannot be measured. */
export type MeasureRun = (run: TextRun) => number | null;

/** A word (pieces of one or more styles with no whitespace between) and the whitespace after it. */
interface Word {
  readonly parts: readonly TextRun[];
  readonly gap: readonly TextRun[];
}

const BREAKING_SPACE = /\s+/;
const HYPHENATED_END = /\p{L}-$/u;

/**
 * Drops the geometry a run had on the original line, which no longer describes it once re-wrapped.
 * @param run A run.
 * @returns The run without its original width and baseline.
 */
function withoutOrigin(run: TextRun): TextRun {
  const { text, fontSize, bold, italic, underline, color } = run;
  return {
    text,
    fontSize,
    bold,
    italic,
    underline,
    color,
    ...(run.fontFamily && { fontFamily: run.fontFamily }),
    ...(run.font && { font: run.font }),
  };
}

/**
 * Joins the runs of soft-wrapped lines into one flow: a line break becomes a space, except after a
 * hyphen that ends a word, which joins the halves without one.
 * @param lines The runs of each line, in reading order.
 * @returns One run list for the whole paragraph.
 */
export function joinLineRuns(lines: readonly (readonly TextRun[])[]): TextRun[] {
  const joined: TextRun[] = [];
  for (const line of lines.filter((runs) => runs.some(({ text }) => text))) {
    const last = joined.at(-1);
    if (last && !/\s$/.test(last.text) && !HYPHENATED_END.test(last.text)) {
      joined[joined.length - 1] = { ...last, text: last.text + " " };
    }
    joined.push(...line.filter(({ text }) => text));
  }
  return joined;
}

/**
 * Splits runs into words, keeping the style of every piece.
 * @param runs The paragraph's runs.
 * @returns The words in order; whitespace before the first word is dropped.
 */
function wordsOf(runs: readonly TextRun[]): Word[] {
  const words: { parts: TextRun[]; gap: TextRun[] }[] = [];
  for (const run of runs) {
    for (const piece of run.text.split(/(\s+)/).filter(Boolean)) {
      const part = { ...withoutOrigin(run), text: piece };
      const current = words.at(-1);
      if (BREAKING_SPACE.test(piece)) {
        if (current) current.gap.push(part);
      } else if (current && !current.gap.length) current.parts.push(part);
      else words.push({ parts: [part], gap: [] });
    }
  }
  return words;
}

/**
 * Identifies the face and size a width depends on.
 * @param run A run.
 * @returns A key equal for runs that measure alike.
 */
export function runWidthKey(run: TextRun): string {
  return JSON.stringify([textRunFont(run), run.fontSize, run.bold, run.italic]);
}

/**
 * Picks, for each face, the first word written in it; a space is measured next to that word.
 * @param words The paragraph's words.
 * @returns The word piece to probe by face key.
 */
function faceWords(words: readonly Word[]): Map<string, TextRun> {
  const faces = new Map<string, TextRun>();
  for (const part of words.flatMap(({ parts }) => parts)) {
    if (!faces.has(runWidthKey(part))) faces.set(runWidthKey(part), part);
  }
  return faces;
}

/**
 * @param part A word piece.
 * @returns The probe whose width minus two words is a space.
 */
function spaceProbe(part: TextRun): TextRun {
  return { ...part, text: `${part.text} ${part.text}` };
}

/**
 * Lists the runs {@link wrapParagraph} will measure, without duplicates: every word piece, and for each
 * face one "word word" probe from which the width of a space is taken.
 * @param runs The paragraph's runs.
 * @returns The runs to measure.
 */
export function wrapProbes(runs: readonly TextRun[]): TextRun[] {
  const words = wordsOf(runs);
  const probes = new Map<string, TextRun>();
  for (const part of words.flatMap(({ parts }) => parts)) probes.set(runWidthKey(part) + part.text, part);
  for (const part of faceWords(words).values()) {
    const probe = spaceProbe(part);
    probes.set(runWidthKey(probe) + probe.text, probe);
  }
  return [...probes.values()];
}

/** Looks widths up lazily and remembers them, so no run is measured twice. */
class Widths {
  private readonly known = new Map<string, number | null>();
  private readonly measure: MeasureRun;
  private readonly faces: ReadonlyMap<string, TextRun>;

  /**
   * @param measure Measures a run.
   * @param faces The word to probe a space next to, by face.
   */
  constructor(measure: MeasureRun, faces: ReadonlyMap<string, TextRun>) {
    this.measure = measure;
    this.faces = faces;
  }

  /**
   * @param run A run to measure.
   * @returns Its width, or null when it cannot be measured.
   */
  word(run: TextRun): number | null {
    const key = runWidthKey(run) + run.text;
    if (!this.known.has(key)) this.known.set(key, this.measure(run));
    return this.known.get(key)!;
  }

  /**
   * @param like A word piece of the face whose space is wanted.
   * @returns The width of one space in that face, or null when it cannot be measured.
   */
  space(like: TextRun): number | null {
    const probe = this.faces.get(runWidthKey(like)) ?? like;
    const single = this.word(probe);
    const pair = this.word(spaceProbe(probe));
    return single === null || pair === null ? null : Math.max(0, pair - 2 * single);
  }
}

/**
 * Measures a word and the space after it.
 * @param word The word.
 * @param widths The width lookup.
 * @returns The widths, or null when something cannot be measured.
 */
function measureWord(word: Word, widths: Widths): { ink: number; gap: number } | null {
  let ink = 0;
  for (const part of word.parts) {
    const width = widths.word(part);
    if (width === null) return null;
    ink += width;
  }
  let gap = 0;
  const like = word.parts.at(-1)!;
  for (const piece of word.gap) {
    const space = widths.space(like);
    if (space === null) return null;
    gap += space * piece.text.length;
  }
  return { ink, gap };
}

/**
 * Breaks a paragraph into lines greedily at spaces. A word wider than a line sits alone on its line and
 * overflows it; words are never split.
 * @param runs The paragraph's runs (see {@link joinLineRuns}).
 * @param geometry The width of the first line and of the rest.
 * @param measure Measures a run; it is called only with {@link wrapProbes} runs.
 * @returns The runs of each line, same-style neighbours merged, or null when a run cannot be measured.
 */
export function wrapParagraph(
  runs: readonly TextRun[],
  geometry: WrapGeometry,
  measure: MeasureRun,
): TextRun[][] | null {
  const words = wordsOf(runs);
  const widths = new Widths(measure, faceWords(words));
  const lines: TextRun[][] = [[]];
  let used = 0;
  let pending: readonly TextRun[] = [];
  let pendingWidth = 0;
  for (const word of words) {
    const size = measureWord(word, widths);
    if (!size) return null;
    const limit = lines.length === 1 ? geometry.firstWidth : geometry.restWidth;
    const current = lines.at(-1)!;
    if (current.length && used + pendingWidth + size.ink > limit) {
      lines.push([]);
      used = 0;
    } else if (current.length) {
      current.push(...pending);
      used += pendingWidth;
    }
    lines.at(-1)!.push(...word.parts);
    used += size.ink;
    pending = word.gap;
    pendingWidth = size.gap;
  }
  return lines.map(mergeNeighbours);
}

/**
 * Merges adjacent runs of the same style into one.
 * @param line One line's pieces.
 * @returns The line with fewer, longer runs.
 */
function mergeNeighbours(line: readonly TextRun[]): TextRun[] {
  const merged: TextRun[] = [];
  for (const run of line) {
    const last = merged.at(-1);
    if (last && sameRunStyle(last, run)) merged[merged.length - 1] = { ...last, text: last.text + run.text };
    else merged.push(run);
  }
  return merged;
}
