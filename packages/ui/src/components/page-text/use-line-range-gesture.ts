import type { ScreenPoint } from "@pdf-editor/core";
import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { marqueeIds, rectBetween, spanIds, type readingOrder } from "./line-range";

type Press = { readonly pointer: number; readonly start: ScreenPoint } & (
  | { readonly kind: "marquee" }
  | { readonly kind: "touch"; readonly anchor: string; readonly timer: ReturnType<typeof setTimeout> }
  | { readonly kind: "range"; readonly anchor: string; readonly ids: readonly string[] }
);

type Lines = ReturnType<typeof readingOrder>;
const SLOP = 6;
const HOLD_MS = 450;

/** @param event The captured gesture. @returns Its position relative to the page. */
function pointOf(event: PointerEvent<SVGElement>): ScreenPoint {
  const rect = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
  return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
}

/**
 * Tracks an empty-paper marquee or a held touch range.
 * @param svg The page overlay.
 * @param lines Text bounds in reading order.
 * @param select Commits the selected ids.
 * @param active Whether selection gestures are enabled.
 * @returns Gesture handlers, live highlight and the marquee.
 */
export function useLineRangeGesture(
  svg: RefObject<SVGSVGElement | null>,
  lines: Lines,
  select: (ids: readonly string[]) => void,
  active: boolean,
) {
  const press = useRef<Press | null>(null);
  const [preview, setPreview] = useState<readonly string[] | null>(null);
  const [marquee, setMarquee] = useState<ReturnType<typeof rectBetween> | null>(null);

  useEffect(() => {
    const element = svg.current;
    if (!active || !element) return;
    // A touch can scroll until it becomes a range. Prevent scrolling only after the hold arms.
    /** @param event The native touch event. @returns Nothing. */
    const stopRangeScroll = (event: TouchEvent) => {
      if (press.current?.kind === "range" && event.cancelable) event.preventDefault();
    };
    /** @param event The key pressed. @returns Nothing. */
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const current = press.current;
      if (current?.kind === "touch") clearTimeout(current.timer);
      press.current = null;
      setPreview(null);
      setMarquee(null);
    };
    element.addEventListener("touchmove", stopRangeScroll, { passive: false });
    document.addEventListener("keydown", escape);
    return () => {
      if (press.current?.kind === "touch") clearTimeout(press.current.timer);
      press.current = null;
      setPreview(null);
      setMarquee(null);
      element.removeEventListener("touchmove", stopRangeScroll);
      document.removeEventListener("keydown", escape);
    };
  }, [active, svg]);

  /** @param event The empty-page press. @returns Nothing. */
  function startMarquee(event: PointerEvent<SVGElement>) {
    if (!event.isPrimary || event.button !== 0 || press.current) return;
    select([]);
    if (event.pointerType === "touch") return;
    if (event.isTrusted) event.currentTarget.setPointerCapture(event.pointerId);
    press.current = { kind: "marquee", pointer: event.pointerId, start: pointOf(event) };
  }

  /** @param event The line press. @param anchor The pressed line id. @returns Nothing. */
  function startTouch(event: PointerEvent<SVGElement>, anchor: string) {
    if (!event.isPrimary || press.current) return;
    if (event.isTrusted) event.currentTarget.setPointerCapture(event.pointerId);
    const pointer = event.pointerId;
    const start = pointOf(event);
    /** @returns Nothing. */
    const hold = () => {
      const ids = [anchor];
      press.current = { kind: "range", pointer, start, anchor, ids };
      setPreview(ids);
    };
    press.current = { kind: "touch", pointer, start, anchor, timer: setTimeout(hold, HOLD_MS) };
  }

  /** @param event The current pointer position. @returns Nothing. */
  function update(event: PointerEvent<SVGElement>) {
    const current = press.current;
    if (current?.pointer !== event.pointerId) return;
    const point = pointOf(event);
    const rect = rectBetween(current.start, point);
    if (current.kind === "touch") {
      if (Math.hypot(rect.width, rect.height) >= SLOP) {
        clearTimeout(current.timer);
        press.current = null;
      }
      return;
    }
    if (current.kind === "marquee") {
      if (Math.hypot(rect.width, rect.height) < SLOP && !marquee) return;
      setMarquee(rect);
      setPreview(marqueeIds(lines, rect));
      return;
    }
    const [end] = marqueeIds(lines, rectBetween(point, point));
    if (end) {
      const ids = spanIds(lines, current.anchor, end);
      press.current = { ...current, ids };
      setPreview(ids);
    }
  }

  /** @param event The pointer that finished. @returns Nothing. */
  function cancel(event: PointerEvent<SVGElement>) {
    const current = press.current;
    if (current?.pointer !== event.pointerId) return;
    if (current.kind === "touch") clearTimeout(current.timer);
    press.current = null;
    setPreview(null);
    setMarquee(null);
  }

  /** @param event The released pointer. @returns Whether it was a short touch tap. */
  function release(event: PointerEvent<SVGElement>): boolean {
    const current = press.current;
    if (current?.pointer !== event.pointerId) return false;
    const point = pointOf(event);
    const rect = rectBetween(current.start, point);
    if (current.kind === "marquee" && (marquee || Math.hypot(rect.width, rect.height) >= SLOP)) {
      select(marqueeIds(lines, rect));
    }
    if (current.kind === "range") {
      const [end] = marqueeIds(lines, rectBetween(point, point));
      select(end ? spanIds(lines, current.anchor, end) : current.ids);
    }
    cancel(event);
    return current.kind === "touch" && Math.hypot(rect.width, rect.height) < SLOP;
  }

  return { preview, marquee, startTouch, startMarquee, update, release, cancel };
}
