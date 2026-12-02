/** Touch-size slider overrides. The `!` is needed: controls.css is unlayered and beats Tailwind utilities. */
export const TOUCH_RANGE = [
  "min-h-11 [&::-webkit-slider-thumb]:size-7! [&::-webkit-slider-thumb]:-mt-2.5!",
  "[&::-moz-range-thumb]:size-7! [&::-webkit-slider-runnable-track]:h-2!",
  "[&::-moz-range-track]:h-2!",
].join(" ");

/** `TOUCH_RANGE` for coarse pointers only. Written out in full so Tailwind can see every class. */
export const COARSE_RANGE = [
  "pointer-coarse:min-h-11 pointer-coarse:[&::-webkit-slider-thumb]:size-7!",
  "pointer-coarse:[&::-webkit-slider-thumb]:-mt-2.5! pointer-coarse:[&::-moz-range-thumb]:size-7!",
  "pointer-coarse:[&::-webkit-slider-runnable-track]:h-2! pointer-coarse:[&::-moz-range-track]:h-2!",
].join(" ");
