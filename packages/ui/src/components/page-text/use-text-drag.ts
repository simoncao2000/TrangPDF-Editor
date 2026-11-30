import type { PageFrame, PageTextObject, ScreenPoint } from "@pdf-editor/core";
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
  readonly startX: number;
  readonly startY: number;
  dragging: boolean;
  readonly candidates: SnapCandidates;
}

export interface TextDrag {
  /** The text being dragged and how far it has moved on screen, while it moves or until the page redraws. */
  readonly moving: { readonly object: PageTextObject; readonly offset: ScreenPoint } | null;
  /** The alignment guides to draw while the text snaps, in page-local pixels. */
  readonly guides: SnapGuideLines | null;
  /** Drops the preview (call when the page's fresh text arrives). */
  clear(): void;
  onPointerDown(event: PointerEvent<SVGElement>, object: PageTextObject): void;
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
  const box = pdfRectToScreen(object.bounds, frame);
  const origin = object.runs?.[0]?.baseline;
  return {
    left: box.left,
    top: box.top,
    right: box.left + box.width,
    bottom: box.top + box.height,
    ...(origin ? { baseline: pdfToScreen(origin, frame).y } : {}),
  };
}

/**
 * Press-and-drag on page text: a drag moves it, a press without movement is a click.
 * @param frame How the page is shown, to turn the screen distance into a PDF distance.
 * @param onMove Records a finished move (dx, dy in points).
 * @param onClick Called for a press that did not move.
 * @param objects The page's text, for alignment guides (the dragged text is skipped).
 * @returns The live preview and handlers to spread on each outline.
 */
export function useTextDrag(
  frame: PageFrame,
  onMove: (object: PageTextObject, dx: number, dy: number) => void,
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
      box: screenBoxOf(state.object, frame),
      delta: { x: event.clientX - state.startX, y: event.clientY - state.startY },
      candidates: state.candidates,
      page,
      threshold: snapThreshold(event.pointerType),
      disabled: event.altKey,
    });
  }

  /** @param object The text being pressed. @returns The lines other text offers, taken once per press. */
  function candidatesFor(object: PageTextObject): SnapCandidates {
    const boxes = objects.filter((other) => other.id !== object.id).map((other) => screenBoxOf(other, frame));
    return snapCandidates({ boxes, page: displayedSize(frame) });
  }

  return {
    moving,
    guides,
    clear,
    onPointerDown(event, object) {
      if (event.button !== 0) return;
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      press.current = {
        pointerId: event.pointerId,
        object,
        startX: event.clientX,
        startY: event.clientY,
        dragging: false,
        candidates: candidatesFor(object),
      };
    },
    onPointerMove(event) {
      const state = press.current;
      if (!state || state.pointerId !== event.pointerId) return;
      const { offset, guides: lines } = offsetOf(state, event);
      const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
      if (!state.dragging && distance < DRAG_THRESHOLD) return;
      state.dragging = true;
      setMoving({ object: state.object, offset });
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
      setMoving({ object: state.object, offset }); // kept until the page redraws with the text moved
      const delta = screenDeltaToPdf(offset, frame);
      onMove(state.object, delta.x, delta.y);
    },
    onPointerCancel(event) {
      if (press.current?.pointerId !== event.pointerId) return;
      press.current = null;
      clear();
    },
  };
}
