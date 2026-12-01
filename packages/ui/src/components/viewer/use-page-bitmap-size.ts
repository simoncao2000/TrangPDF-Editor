import { useEffect, useState } from "react";

interface BitmapSize {
  readonly width: number;
  readonly height: number;
}

/** Wait after a zoom or resize before requesting another sharp bitmap. */
const RESIZE_SETTLE_MS = 120;

/**
 * Schedules a new bitmap size after the existing size changes.
 * @param settled The bitmap size currently requested.
 * @param target The size at the latest zoom or layout.
 * @param redraw Updates the requested bitmap size.
 * @returns A cleanup for a pending resize, if there is one.
 */
export function scheduleBitmapResize(
  settled: BitmapSize,
  target: BitmapSize,
  redraw: (size: BitmapSize) => void,
): (() => void) | undefined {
  if (settled.width === target.width && settled.height === target.height) return;
  const timer = setTimeout(() => redraw(target), RESIZE_SETTLE_MS);
  return () => clearTimeout(timer);
}

/**
 * Uses the first measured size immediately and debounces subsequent size changes.
 * @param target The current target bitmap size in device pixels.
 * @returns The bitmap size to request.
 */
export function usePageBitmapSize(target: BitmapSize): BitmapSize {
  const { width, height } = target;
  const [settled, setSettled] = useState(target);
  useEffect(() => scheduleBitmapResize(settled, { width, height }, setSettled), [settled, width, height]);
  return settled;
}
