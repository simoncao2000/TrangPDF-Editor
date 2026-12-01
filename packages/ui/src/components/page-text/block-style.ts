/** The style of a selected paragraph: what its lines share, and how a format-bar change maps onto them. */
import { objectRuns, textRunFont, type PageTextObject, type RunChange, type TextRun } from "@pdf-editor/core";
import { embeddedRunFont } from "../text-format/font-model";
import type { RunStyle } from "../text-format/text-runs";
import type { TextStyle } from "../text-format/use-text-style";

/** Sizes closer than this many points count as equal. */
const SIZE_TOLERANCE = 0.05;

/**
 * Identifies a run's face, so two runs in one family but different embedded fonts count as different.
 * @param run The run.
 * @returns A key that is equal for equal faces.
 */
function faceKey(run: TextRun): string {
  const font = textRunFont(run);
  return font.kind === "embedded" ? `embedded:${font.fontId}` : `standard:${font.family}`;
}

/**
 * @param values The values to compare.
 * @param same Whether two values are equal.
 * @returns The common value, or null when the values differ or there are none.
 */
function common<T>(values: readonly T[], same: (a: T, b: T) => boolean): T | null {
  const [first] = values;
  return first !== undefined && values.every((value) => same(value, first)) ? first : null;
}

/**
 * Reads the style the lines of a paragraph share; an attribute that differs between lines reads as null (mixed).
 * List markers count only for size and colour, as only those change for them.
 * @param objects The paragraph's text fragments.
 * @param markerIds The fragments holding list markers.
 * @returns The shared style, in the shape the format controls use.
 */
export function sharedBlockStyle(objects: readonly PageTextObject[], markerIds: readonly string[]): TextStyle {
  const markers = new Set(markerIds);
  const all = objects.flatMap(objectRuns);
  const body = objects.filter((object) => !markers.has(object.id)).flatMap(objectRuns);
  const text = body.length ? body : all;
  const face = common(text.map(faceKey), (a, b) => a === b);
  const size = common(
    all.map((run) => run.fontSize),
    (a, b) => Math.abs(a - b) < SIZE_TOLERANCE,
  );
  const color = common(
    all.map((run) => run.color),
    (a, b) => a.r === b.r && a.g === b.g && a.b === b.b,
  );
  return {
    fontFamily: face === null ? null : (text[0]!.fontFamily ?? "Helvetica"),
    fontSize: size,
    color,
    bold: common(
      text.map((run) => run.bold),
      Object.is,
    ),
    italic: common(
      text.map((run) => run.italic),
      Object.is,
    ),
    underline: common(
      text.map((run) => run.underline),
      Object.is,
    ),
  };
}

/**
 * Turns a format-bar change into a change for every run of the paragraph.
 * @param patch The changed attributes.
 * @param shared The style the lines share now (to pick a face weight for a new font).
 * @param markerIds The fragments holding list markers.
 * @returns The change for the core command.
 */
export function runChangeOf(patch: Partial<RunStyle>, shared: TextStyle, markerIds: readonly string[]): RunChange {
  const font = patch.fontChoice
    ? embeddedRunFont(patch.fontChoice, patch.bold ?? shared.bold === true, patch.italic ?? shared.italic === true)
    : undefined;
  return {
    ...(patch.fontFamily && { fontFamily: patch.fontFamily }),
    ...(font && { font }),
    ...(patch.fontSize !== undefined && { fontSize: patch.fontSize }),
    ...(patch.color && { color: patch.color }),
    ...(patch.bold !== undefined && { bold: patch.bold }),
    ...(patch.italic !== undefined && { italic: patch.italic }),
    ...(patch.underline !== undefined && { underline: patch.underline }),
    markerIds,
  };
}
