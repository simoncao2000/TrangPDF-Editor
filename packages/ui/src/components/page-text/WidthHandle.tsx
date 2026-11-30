import { useRef, type CSSProperties, type PointerEvent } from "react";

interface WidthHandleProps {
  /** Which edge of the paragraph the handle sits on. */
  readonly side: "left" | "right";
  /** The edge's current shift in screen pixels. */
  readonly shift: number;
  /** @param next The edge's new shift, before limits. @returns Nothing. */
  onShift(next: number): void;
  readonly style?: CSSProperties;
}

/** Keyboard step, in screen pixels. */
const KEY_STEP = 8;

/**
 * A grip on a side of the paragraph frame; dragging it (or pressing the arrow keys) changes the wrap width.
 * @param props The side, the edge's shift and its change callback.
 * @returns A slider-like button.
 */
export function WidthHandle({ side, shift, onShift, style }: WidthHandleProps) {
  const drag = useRef<{ id: number; x: number; shift: number } | null>(null);

  /** @param event The press. @returns Nothing. */
  const down = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, shift };
  };
  /** @param event The move. @returns Nothing. */
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const start = drag.current;
    if (start?.id === event.pointerId) onShift(start.shift + event.clientX - start.x);
  };
  /** @param event The release. @returns Nothing. */
  const up = (event: PointerEvent<HTMLButtonElement>) => {
    if (drag.current?.id === event.pointerId) drag.current = null;
  };

  return (
    <button
      type="button"
      data-annotation=""
      aria-label={`Wrap width, ${side} edge`}
      className="absolute top-1/2 h-8 w-2 -translate-y-1/2 cursor-ew-resize touch-none rounded-sm bg-paper-focus/80 outline-none focus-visible:ring-2 focus-visible:ring-paper-focus"
      style={{ [side]: -4, ...style }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        event.stopPropagation();
        onShift(shift + (event.key === "ArrowLeft" ? -KEY_STEP : KEY_STEP));
      }}
    />
  );
}
