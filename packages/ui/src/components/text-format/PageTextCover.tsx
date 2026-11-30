import type { ComponentProps, CSSProperties } from "react";

interface PageTextCoverProps extends Pick<ComponentProps<"div">, "children" | "onKeyDownCapture" | "style"> {
  background: string;
  width: number;
  height: number;
  /** Factor the content is laid out larger by and painted smaller by, so on-screen size is unchanged. */
  inflate?: number;
  /** Page rotation in degrees, applied around the centre of the line box. */
  rotation?: number;
}

/** Outline width and offset in CSS pixels. */
const OUTLINE_PX = 2;

/**
 * Builds the transform that paints an inflated box at its original size.
 * @param width The on-screen box width in CSS pixels.
 * @param height The on-screen box height in CSS pixels.
 * @param inflate The layout inflation factor.
 * @param rotation Page rotation in degrees.
 * @returns A CSS transform, or undefined when nothing changes.
 */
function coverTransform(width: number, height: number, inflate: number, rotation: number): string | undefined {
  const parts: string[] = [];
  if (rotation) {
    parts.push(
      `translate(${width / 2}px, ${height / 2}px) rotate(${rotation}deg) translate(${-width / 2}px, ${-height / 2}px)`,
    );
  }
  if (inflate !== 1) parts.push(`scale(${1 / inflate})`);
  return parts.length ? parts.join(" ") : undefined;
}

/**
 * Keeps the sampled paper behind the draft over the full area occupied by the original glyphs.
 * @param props The paper colour, original line dimensions and editable content.
 * @returns The positioned cover and its contents.
 */
export function PageTextCover({
  background,
  width,
  height,
  inflate = 1,
  rotation = 0,
  style,
  ...content
}: PageTextCoverProps) {
  const inflated: CSSProperties =
    inflate === 1 && !rotation
      ? {}
      : {
          transform: coverTransform(width, height, inflate, rotation),
          transformOrigin: rotation || inflate !== 1 ? "0 0" : undefined,
          outlineWidth: OUTLINE_PX * inflate,
          outlineOffset: inflate === 1 ? undefined : OUTLINE_PX * inflate,
        };
  return (
    <div
      {...content}
      data-inflate={inflate === 1 ? undefined : inflate}
      className="absolute grid w-max items-center rounded-none outline-2 outline-offset-1 outline-paper-focus/70 outline-dashed"
      style={{
        ...style,
        ...inflated,
        backgroundColor: background,
        minWidth: width * inflate,
        minHeight: height * inflate,
      }}
    />
  );
}
