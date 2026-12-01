import { TEXT_OUTLINE_GAP } from "./frame-edge";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { onFrameEdge } from "./frame-edge";
import { insetBox, pointerDelta } from "./frame-move";
import { SnapGuides } from "./SnapGuides";
import {
  snapCandidates,
  snapMove,
  snapThreshold,
  type SnapBox,
  type SnapCandidates,
  type SnapGuideLines,
} from "./snap-guides";

const ZERO = { x: 0, y: 0 };

/** Inset the move outline enough to keep its hit band outside the edited text. */
const FRAME_OUTLINE_INSET = 2;

/** Marks the page's outlined text lines so a moving frame can line up with them. */
export const TEXT_LINE_ATTRIBUTE = "data-text-line";

/** Carries a text line's baseline (page-local pixels) so a moving frame can line its own baseline up with it. */
export const TEXT_BASELINE_ATTRIBUTE = "data-text-baseline";

/** What the frame needs to know about the text it wraps. */
export interface FrameMoveOptions {
  /** How far the frame extends beyond the text on each side (default: the outline inset). */
  readonly inset?: number;
  /** The edited line's id, so it never snaps to its own original position. */
  readonly skip?: string;
  /** Distance from the frame's top to the text baseline, when known. */
  readonly baseline?: number;
}
/**
 * @param page The page element.
 * @param pageBox The page's bounds on screen.
 * @param skip The text line (by id) that is being edited, if any.
 * @returns The other text lines' boxes in page-local pixels.
 */
function textLineBoxes(page: Element, pageBox: DOMRect, skip?: string): SnapBox[] {
  const boxes: SnapBox[] = [];
  for (const line of page.querySelectorAll(`[${TEXT_LINE_ATTRIBUTE}]`)) {
    if (line.getAttribute(TEXT_LINE_ATTRIBUTE) === skip || line.classList.contains("invisible")) continue;
    const rect = line.getBoundingClientRect();
    const baseline = Number(line.getAttribute(TEXT_BASELINE_ATTRIBUTE));
    boxes.push({
      ...(line.hasAttribute(TEXT_BASELINE_ATTRIBUTE) && Number.isFinite(baseline) ? { baseline } : {}),
      left: rect.left - pageBox.left + TEXT_OUTLINE_GAP,
      right: rect.right - pageBox.left - TEXT_OUTLINE_GAP,
      top: rect.top - pageBox.top + TEXT_OUTLINE_GAP,
      bottom: rect.bottom - pageBox.top - TEXT_OUTLINE_GAP,
    });
  }
  return boxes;
}

/**
 * @param frame The frame's bounds on screen at pointer down.
 * @param pageBox The page's bounds on screen.
 * @param inset How far the frame extends beyond its text.
 * @param baseline Distance from the frame's top to the text baseline, if known.
 * @returns The wrapped text's box in page-local pixels.
 */
function draggedBox(frame: DOMRect, pageBox: DOMRect, inset: number, baseline?: number): SnapBox {
  const text = insetBox(frame, inset);
  return {
    left: text.left - pageBox.left,
    right: text.right - pageBox.left,
    top: text.top - pageBox.top,
    bottom: text.bottom - pageBox.top,
    ...(baseline === undefined ? {} : { baseline: frame.top - pageBox.top + baseline }),
  };
}

/**
 * @param options The text inset, the line being edited and its baseline offset.
 * @returns A marker for the outline, its live translation, and its translation at commit time.
 */
export function useFrameMove(options: FrameMoveOptions = {}) {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const lastGuides = useRef<SnapGuideLines>({});
  const marker = useRef<HTMLSpanElement>(null);
  const offsetRef = useRef(ZERO);
  const [offset, setOffset] = useState(ZERO);
  const [snap, setSnap] = useState<{ host: Element; guides: SnapGuideLines } | null>(null);

  useLayoutEffect(() => {
    const frame = marker.current?.parentElement;
    const page = frame?.closest("[data-page]");
    if (!frame || !page) return;
    let drag:
      | {
          id: number;
          start: typeof ZERO;
          initial: typeof ZERO;
          box: DOMRect;
          page: DOMRect;
          candidates: SnapCandidates;
        }
      | undefined;
    let hover: HTMLElement | SVGElement | undefined;
    let previousCursor = "";

    /** @returns Nothing. */
    function restoreCursor() {
      if (hover) hover.style.cursor = previousCursor;
      hover = undefined;
    }

    /** @param next The translated screen position. @returns Nothing. */
    function update(next: typeof ZERO) {
      offsetRef.current = next;
      setOffset(next);
    }

    /** @param event The pointer over or near the frame. @returns Whether the outline accepts the press. */
    function edge(event: PointerEvent) {
      const target = event.target;
      if (
        !(target instanceof Element) ||
        !page?.contains(target) ||
        target.closest("button, input, [data-text-style-controls]")
      )
        return false;
      const box = marker.current?.getBoundingClientRect();
      return !!box && onFrameEdge(box, { x: event.clientX, y: event.clientY }, event.pointerType);
    }

    /** @param event The primary pointer press. @returns Nothing. */
    function down(event: PointerEvent) {
      if (drag || event.button || !frame || !page || !edge(event)) return;
      event.preventDefault();
      event.stopPropagation();
      const pageBox = page.getBoundingClientRect();
      drag = {
        id: event.pointerId,
        start: { x: event.clientX, y: event.clientY },
        initial: offsetRef.current,
        box: frame.getBoundingClientRect(),
        page: pageBox,
        candidates: snapCandidates({
          boxes: textLineBoxes(page, pageBox, latest.current.skip),
          page: { width: pageBox.width, height: pageBox.height },
        }),
      };
      frame.setPointerCapture(event.pointerId);
    }

    /** @param guides The guides to show; state only changes when a guide actually moves. @returns Nothing. */
    function showGuides(guides: SnapGuideLines) {
      if (guides.x === lastGuides.current.x && guides.y === lastGuides.current.y) return;
      lastGuides.current = guides;
      setSnap(page && (guides.x !== undefined || guides.y !== undefined) ? { host: page, guides } : null);
    }

    /** @param event The hovering or captured pointer. @returns Nothing. */
    function move(event: PointerEvent) {
      if (drag) {
        if (drag.id !== event.pointerId) return;
        const { start, initial, box, page: pageBox, candidates } = drag;
        const result = snapMove({
          box: draggedBox(box, pageBox, latest.current.inset ?? FRAME_OUTLINE_INSET, latest.current.baseline),
          delta: pointerDelta(start, { x: event.clientX, y: event.clientY }),
          candidates,
          page: { width: pageBox.width, height: pageBox.height },
          threshold: snapThreshold(event.pointerType),
          disabled: event.altKey,
        });
        update({ x: initial.x + result.offset.x, y: initial.y + result.offset.y });
        showGuides(result.guides);
        event.stopPropagation();
        return;
      }
      restoreCursor();
      if (!edge(event) || !(event.target instanceof HTMLElement || event.target instanceof SVGElement)) return;
      hover = event.target;
      previousCursor = hover.style.cursor;
      hover.style.cursor = "move";
    }

    /** @param event The completed or cancelled pointer. @returns Nothing. */
    function end(event: PointerEvent) {
      if (!drag || drag.id !== event.pointerId) return;
      if (event.type === "pointercancel") update(drag.initial);
      showGuides({});
      drag = undefined;
      restoreCursor();
    }

    /** @param event The keyboard event during capture. @returns Nothing. */
    function escape(event: KeyboardEvent) {
      if (!drag || event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      update(drag.initial);
      showGuides({});
      if (frame?.hasPointerCapture(drag.id)) frame.releasePointerCapture(drag.id);
      drag = undefined;
      restoreCursor();
    }

    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", end, true);
    window.addEventListener("pointercancel", end, true);
    window.addEventListener("lostpointercapture", end, true);
    window.addEventListener("keydown", escape, true);
    return () => {
      restoreCursor();
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", end, true);
      window.removeEventListener("pointercancel", end, true);
      window.removeEventListener("lostpointercapture", end, true);
      window.removeEventListener("keydown", escape, true);
    };
  }, []);
  const edges = (
    <>
      <span
        ref={marker}
        aria-hidden="true"
        className="pointer-events-none absolute"
        style={{ inset: FRAME_OUTLINE_INSET }}
      />
      {snap && createPortal(<SnapGuides guides={snap.guides} />, snap.host)}
    </>
  );
  return { offset, offsetRef, edges };
}
