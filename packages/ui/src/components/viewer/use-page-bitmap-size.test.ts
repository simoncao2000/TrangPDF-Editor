import { expect, mock, spyOn, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { scheduleBitmapResize, usePageBitmapSize } from "./use-page-bitmap-size";

const firstMeasurement = { width: 1100, height: 1424 };
const nextMeasurement = { width: 900, height: 1165 };

/** @returns A readout of the bitmap size on the first render. */
function FirstBitmapSize() {
  const { width, height } = usePageBitmapSize(firstMeasurement);
  return createElement("output", null, `${width}×${height}`);
}

test("the first measured fit size is available on mount", () => {
  expect(renderToStaticMarkup(createElement(FirstBitmapSize))).toBe("<output>1100×1424</output>");
});

test("later sizes wait 120 ms and can be cancelled by another resize", async () => {
  const setTimer = spyOn(globalThis, "setTimeout");
  const clearTimer = spyOn(globalThis, "clearTimeout");
  const cancelled = mock();
  try {
    const stop = scheduleBitmapResize(firstMeasurement, nextMeasurement, cancelled);
    expect(setTimer).toHaveBeenLastCalledWith(expect.any(Function), 120);
    expect(cancelled).not.toHaveBeenCalled();
    const timer = setTimer.mock.results.at(-1)!.value;
    stop?.();
    expect(clearTimer).toHaveBeenCalledWith(timer);
    const next = await new Promise((resolve) => scheduleBitmapResize(firstMeasurement, nextMeasurement, resolve));
    expect(next).toEqual(nextMeasurement);
    expect(cancelled).not.toHaveBeenCalled();
  } finally {
    setTimer.mockRestore();
    clearTimer.mockRestore();
  }
});
