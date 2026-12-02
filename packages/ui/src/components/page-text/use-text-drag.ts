import { unionBounds } from "./line-range";
import { POINTER_GESTURE_SLOP } from "./use-line-range-gesture";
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

/** A press that moves less than this (CSS pixels) does not move the text. */
const DRAG_THRESHOLD = 3;

/** @param event The pointer event. @returns Whether any modifier is held. */
function hasModifier(event: PointerEvent<SVGElement>): boolean {
  return event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
}

interface Press {
  readonly pointerId: number;
  /** Every line that moves with the pressed one (just itself for a single line). */
  readonly lines: readonly PageTextObject[];
  readonly startX: number;
  readonly startY: number;
  readonly canClick: boolean;
  readonly threshold: number;
  readonly dragging: boolean;
  readonly box: SnapBox;
  readonly candidates: SnapCandidates;
}

export interface TextDrag {
  /** The text being dragged and how far it has moved on screen, while it moves or until the page redraws. */
  readonly moving: {
    readonly lines: readonly PageTextObject[];
    readonly offset: ScreenPoint;
  } | null;
  /** The alignment guides to draw while the text snaps, in page-local pixels. */
  readonly guides: SnapGuideLines | null;
  /** Drops the preview (call when the page's fresh text arrives). */
  clear(): void;
  onPointerDown(event: PointerEvent<SVGElement>, object: PageTextObject, lines?: readonly PageTextObject[]): void;
  onPointerMove(event: PointerEvent<SVGElement>): void;
  /** @param event The released pointer. @returns Whether this was an unmodified click. */
  onPointerUp(event: PointerEvent<SVGElement>): boolean;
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
 * Press-and-drag on page text: a drag moves it, a stationary press leaves it in place.
 * @param frame How the page is shown, to turn the screen distance into a PDF distance.
 * @param onMove Records a finished move of the dragged lines (dx, dy in points).
 * @param objects The page's text, for alignment guides (the dragged text is skipped).
 * @returns The live preview and handlers to spread on each outline.
 */
export function useTextDrag(
  frame: PageFrame,
  onMove: (lines: readonly PageTextObject[], dx: number, dy: number) => void,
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
    /** @param event The press. @param object The pressed line. @param lines The lines to move. @returns Nothing. */
    onPointerDown(event, object, lines = [object]) {
      if (event.button !== 0) return;
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      press.current = {
        pointerId: event.pointerId,
        lines,
        startX: event.clientX,
        startY: event.clientY,
        canClick: !hasModifier(event),
        threshold: event.pointerType === "pen" ? POINTER_GESTURE_SLOP : DRAG_THRESHOLD,
        dragging: false,
        box: lines.length === 1 ? screenBoxOf(object, frame) : screenBounds(unionBounds([object, ...lines]), frame),
        candidates: candidatesFor(lines),
      };
    },
    onPointerMove(event) {
      const state = press.current;
      if (!state || state.pointerId !== event.pointerId) return;
      const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
      if (!state.dragging && distance < state.threshold) return;
      const { offset, guides: lines } = offsetOf(state, event);
      press.current = { ...state, dragging: true };
      setMoving({ lines: state.lines, offset });
      setGuides(lines.x === undefined && lines.y === undefined ? null : lines);
    },
    /** @param event The release. @returns Whether this was an unmodified click. */
    onPointerUp(event) {
      const state = press.current;
      if (!state || state.pointerId !== event.pointerId) return false;
      press.current = null;
      if (!state.dragging) {
        const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
        return state.canClick && !hasModifier(event) && distance < state.threshold;
      }
      const { offset } = offsetOf(state, event);
      setGuides(null);
      // Kept until the page redraws with the text moved.
      setMoving({ lines: state.lines, offset });
      const delta = screenDeltaToPdf(offset, frame);
      onMove(state.lines, delta.x, delta.y);
      return false;
    },
    onPointerCancel(event) {
      if (press.current?.pointerId !== event.pointerId) return;
      press.current = null;
      clear();
    },
  };
}
