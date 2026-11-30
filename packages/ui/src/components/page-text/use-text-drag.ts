import type { PageFrame, PageTextObject, ScreenPoint } from "@pdf-editor/core";
import type { PdfRect } from "@pdf-editor/shared";
import { displayedSize, pdfRectToScreen, screenDeltaToPdf } from "@pdf-editor/core";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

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
  /** Drops the preview (call when the page's fresh text arrives). */
  clear(): void;
  onPointerDown(event: PointerEvent<SVGElement>, object: PageTextObject, lines?: readonly PageTextObject[]): void;
  onPointerMove(event: PointerEvent<SVGElement>): void;
  onPointerUp(event: PointerEvent<SVGElement>): void;
  onPointerCancel(event: PointerEvent<SVGElement>): void;
}

/**
 * Press-and-drag on page text: a drag moves it, a press without movement is a click.
 * @param frame How the page is shown, to turn the screen distance into a PDF distance.
 * @param onMove Records a finished move of the dragged lines (dx, dy in points).
 * @param onClick Called for a press that did not move.
 * @returns The live preview and handlers to spread on each outline.
 */
export function useTextDrag(
  frame: PageFrame,
  onMove: (lines: readonly PageTextObject[], dx: number, dy: number) => void,
  onClick?: (object: PageTextObject, point: ScreenPoint) => void,
): TextDrag {
  const press = useRef<Press | null>(null);
  const [moving, setMoving] = useState<TextDrag["moving"]>(null);

  const clear = useCallback(() => setMoving(null), []);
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

  /** @param state The captured press. @param event The latest pointer position. @returns The bounded displacement. */
  function offsetOf(state: Press, event: PointerEvent<SVGElement>): ScreenPoint {
    const box = pdfRectToScreen(unionBounds(state.lines), frame);
    const page = displayedSize(frame);
    return {
      x: Math.max(-box.left, Math.min(event.clientX - state.startX, page.width - box.left - box.width)),
      y: Math.max(-box.top, Math.min(event.clientY - state.startY, page.height - box.top - box.height)),
    };
  }

  return {
    moving,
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
      };
    },
    onPointerMove(event) {
      const state = press.current;
      if (!state || state.pointerId !== event.pointerId) return;
      const offset = offsetOf(state, event);
      const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
      if (!state.dragging && distance < DRAG_THRESHOLD) return;
      state.dragging = true;
      setMoving({ object: state.object, lines: state.lines, offset });
    },
    onPointerUp(event) {
      const state = press.current;
      if (!state || state.pointerId !== event.pointerId) return;
      press.current = null;
      if (!state.dragging) {
        onClick?.(state.object, { x: event.clientX, y: event.clientY });
        return;
      }
      const offset = offsetOf(state, event);
      // Kept until the page redraws with the text moved.
      setMoving({ object: state.object, lines: state.lines, offset });
      const delta = screenDeltaToPdf(offset, frame);
      onMove(state.lines, delta.x, delta.y);
    },
    onPointerCancel(event) {
      if (press.current?.pointerId !== event.pointerId) return;
      press.current = null;
      setMoving(null);
    },
  };
}
