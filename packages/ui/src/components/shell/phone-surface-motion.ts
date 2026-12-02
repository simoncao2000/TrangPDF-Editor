/** Shared entry motion for phone menu cards. */
export const PHONE_SURFACE_MOTION = [
  "transition-[opacity,transform] ease-(--curve-out) motion-reduce:transition-opacity",
  "duration-(--phone-menu-rise) starting:opacity-0 motion-safe:starting:transform-[translateY(14px)_scale(.94)]",
].join(" ");
