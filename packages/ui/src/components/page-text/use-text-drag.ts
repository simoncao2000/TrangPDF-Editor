import type { PageFrame, PageTextObject, ScreenPoint } from "@pdf-editor/core";
import type { PdfRect } from "@pdf-editor/shared";
import { displayedSize, pdfRectToScreen, pdfToScreen, screenDeltaToPdf } from "@pdf-editor/core";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import {
  snapCandidates,
  snapMove,
  snapThreshold,
  type SnapBox,
  type SnapCandidates,
  type SnapGuideLines,
} from "../text-format/snap-guides";

/** A press that moves less than this (CSS pixels) is a click: it opens the editor instead. */
const DRAG_THRESHOLD = 3;

interface Press {
  readonly pointerId: number;
  readonly object: PageTextObject;
  /** Every line that moves with the pressed one (just itself for a single line). */
  readonly lines: readonly PageTextObject[];
  readonly startX: number;
  readonly startY: number;
  dragging: boolean;
  readonly box: SnapBox;
  readonly candidates: SnapCandidates;
}

/**
 * Finds the box around some lines.
 * @param lines The lines.
 * @returns The union of their bounds in PDF space.
 */
function unionBounds(lines: readonly PageTextObject[]): PdfRect {
  const left = Math.min(...lines.map((line) => line.bounds.x));
  const bottom = Math.min(...lines.map((line) => line.bounds.y));
  const right = Math.max(...lines.map((line) => line.bounds.x + line.bounds.width));
  const top = Math.max(...lines.map((line) => line.bounds.y + line.bounds.height));
  return { x: left, y: bottom, width: right - left, height: top - bottom };
}

export interface TextDrag {
  /** The text being dragged and how far it has moved on screen, while it moves or until the page redraws. */
  readonly moving: {
    readonly object: PageTextObject;
    readonly lines: readonly PageTextObject[];
    readonly offset: ScreenPoint;
  } | null;
  /** The alignment guides to draw while the text snaps, in page-local pixels. */
  readonly guides: SnapGuideLines | null;
  /** Drops the preview (call when the page's fresh text arrives). */
  clear(): void;
  onPointerDown(event: PointerEvent<SVGElement>, object: PageTextObject, lines?: readonly PageTextObject[]): void;
  onPointerMove(event: PointerEvent<SVGElement>): void;
  onPointerUp(event: PointerEvent<SVGElement>): void;
  onPointerCancel(event: PointerEvent<SVGElement>): void;
}

/**
 * @param object A page text line.
 * @param frame How the page is shown.
 * @returns The line's box in page-local pixels, with its first baseline when it has one.
 */
export function screenBoxOf(object: PageTextObject, frame: PageFrame): SnapBox {
  const origin = object.runs?.[0]?.baseline;
  return {
    ...screenBounds(object.bounds, frame),
    ...(origin ? { baseline: pdfToScreen(origin, frame).y } : {}),
  };
}

/** @param bounds A PDF rectangle. @param frame How the page is shown. @returns Its box in page-local pixels. */
function screenBounds(bounds: PdfRect, frame: PageFrame): SnapBox {
  const box = pdfRectToScreen(bounds, frame);
  return {
    left: box.left,
    top: box.top,
    right: box.left + box.width,
    bottom: box.top + box.height,
  };
}

/**
 * Press-and-drag on page text: a drag moves it, a press without movement is a click.
 * @param frame How the page is shown, to turn the screen distance into a PDF distance.
 * @param onMove Records a finished move of the dragged lines (dx, dy in points).
 * @param onClick Called for a press that did not move.
 * @param objects The page's text, for alignment guides (the dragged text is skipped).
 * @returns The live preview and handlers to spread on each outline.
 */
export function useTextDrag(
  frame: PageFrame,
  onMove: (lines: readonly PageTextObject[], dx: number, dy: number) => void,
  onClick?: (object: PageTextObject, point: ScreenPoint) => void,
  objects: readonly PageTextObject[] = [],
): TextDrag {
  const press = useRef<Press | null>(null);
  const [moving, setMoving] = useState<TextDrag["moving"]>(null);
  const [guides, setGuides] = useState<SnapGuideLines | null>(null);

  const clear = useCallback(() => {
    setMoving(null);
    setGuides(null);
  }, []);
  useEffect(() => {
    /** @param event The key pressed during a drag. @returns Nothing. */
    function cancel(event: KeyboardEvent) {
      if (event.key !== "Escape" || !press.current) return;
      press.current = null;
      clear();
    }
    document.addEventListener("keydown", cancel);
    return () => document.removeEventListener("keydown", cancel);
  }, [clear]);

  /** @param state The captured press. @param event The latest pointer position. @returns The snapped, bounded move. */
  function offsetOf(state: Press, event: PointerEvent<SVGElement>) {
    const page = displayedSize(frame);
    return snapMove({
      box: state.box,
      delta: { x: event.clientX - state.startX, y: event.clientY - state.startY },
      candidates: state.candidates,
      page,
      threshold: snapThreshold(event.pointerType),
      disabled: event.altKey,
    });
  }

  /** @param lines The moving lines. @returns The guides offered by the page and stationary lines. */
  function candidatesFor(lines: readonly PageTextObject[]): SnapCandidates {
    const movingIds = new Set(lines.map(({ id }) => id));
    const boxes = objects.filter(({ id }) => !movingIds.has(id)).map((other) => screenBoxOf(other, frame));
    return snapCandidates({ boxes, page: displayedSize(frame) });
  }

  return {
    moving,
    guides,
    clear,
    onPointerDown(event, object, lines = [object]) {
      if (event.button !== 0) return;
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      press.current = {
        pointerId: event.pointerId,
        object,
        lines,
        startX: event.clientX,
        startY: event.clientY,
        dragging: false,
        box: lines.length === 1 ? screenBoxOf(lines[0]!, frame) : screenBounds(unionBounds(lines), frame),
        candidates: candidatesFor(lines),
      };
    },
    onPointerMove(event) {
      const state = press.current;
      if (!state || state.pointerId !== event.pointerId) return;
      const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
      if (!state.dragging && distance < DRAG_THRESHOLD) return;
      const { offset, guides: lines } = offsetOf(state, event);
      state.dragging = true;
      setMoving({ object: state.object, lines: state.lines, offset });
      setGuides(lines.x === undefined && lines.y === undefined ? null : lines);
    },
    onPointerUp(event) {
      const state = press.current;
      if (!state || state.pointerId !== event.pointerId) return;
      press.current = null;
      if (!state.dragging) {
        onClick?.(state.object, { x: event.clientX, y: event.clientY });
        return;
      }
      const { offset } = offsetOf(state, event);
      setGuides(null);
      // Kept until the page redraws with the text moved.
      setMoving({ object: state.object, lines: state.lines, offset });
      const delta = screenDeltaToPdf(offset, frame);
      onMove(state.lines, delta.x, delta.y);
    },
    onPointerCancel(event) {
      if (press.current?.pointerId !== event.pointerId) return;
      press.current = null;
      clear();
    },
  };
}
