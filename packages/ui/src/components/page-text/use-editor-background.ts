import type { Rgb } from "@pdf-editor/core";
import { useLayoutEffect, type RefObject } from "react";
import { cssColor } from "../annotations/annotation-display";
import { editorBackground, pixelsIn, ringOf } from "./editor-background";

/** Extra room around the edited text for the caret and glyph overhang. */
export const PAD = 2;
/** Distance beyond the editor padding used to sample the page background. */
const SAMPLE_GAP = 2;

/** The custom property holding the sampled paper colour. */
const PAPER = "--editor-paper";

/** A rectangle in the page's on-screen pixels. */
export interface ScreenBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Samples the paper around the original text so the editor can cover the glyphs it replaces.
 * @param overlay The editor's container, used to find the page canvas.
 * @param box The area the original text covers, in on-screen pixels.
 * @param ink The text colour, used to pick a contrasting fallback.
 * @returns A CSS colour for the editor's background: the sampled paper once it is known.
 */
export function useEditorBackground(overlay: RefObject<HTMLElement | null>, box: ScreenBox, ink: Rgb): string {
  const fallback = cssColor(editorBackground([], ink));
  useLayoutEffect(() => {
    const canvas = overlay.current
      ?.closest("[data-page]")
      ?.querySelector<HTMLCanvasElement>("canvas[data-page-canvas]");
    if (!canvas) return;
    const reach = PAD + SAMPLE_GAP;
    const pixels = pixelsIn(canvas, {
      left: box.left - reach,
      top: box.top - reach,
      width: box.width + 2 * reach,
      height: box.height + 2 * reach,
    });
    overlay.current?.style.setProperty(PAPER, cssColor(editorBackground(pixels ? ringOf(pixels) : [], ink)));
  }, [overlay, box.left, box.top, box.width, box.height, ink]);
  return `var(${PAPER}, ${fallback})`;
}
