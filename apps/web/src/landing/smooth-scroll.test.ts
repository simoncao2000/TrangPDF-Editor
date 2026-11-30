/// <reference types="bun" />

import { expect, test } from "bun:test";
import { shouldSmoothScroll } from "./smooth-scroll";

test.each([
  [false, true, true],
  [false, false, false],
  [true, true, false],
  [true, false, false],
])("reduced motion %s and fine pointer %s enable smoothing: %s", (reducedMotion, finePointer, enabled) => {
  expect(shouldSmoothScroll(reducedMotion, finePointer)).toBe(enabled);
});
