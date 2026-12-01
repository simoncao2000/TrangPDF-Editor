/** A transform and the origin it is applied around. */
export interface CoverTransform {
  readonly transform: string;
  readonly origin: string;
}

/**
 * Builds the transform that paints an inflated box at its original size, rotated about its visual centre.
 * @param width The on-screen box width in CSS pixels.
 * @param height The on-screen box height in CSS pixels.
 * @param inflate The layout inflation factor.
 * @param rotation Page rotation in degrees.
 * @returns The CSS transform and origin, or undefined when nothing changes.
 */
export function coverTransform(
  width: number,
  height: number,
  inflate: number,
  rotation: number,
): CoverTransform | undefined {
  if (inflate === 1) return rotation ? { transform: `rotate(${rotation}deg)`, origin: "center" } : undefined;
  const cx = (width * inflate) / 2;
  const cy = (height * inflate) / 2;
  const spin = rotation ? ` translate(${cx}px, ${cy}px) rotate(${rotation}deg) translate(${-cx}px, ${-cy}px)` : "";
  return { transform: `scale(${1 / inflate})${spin}`, origin: "0 0" };
}
