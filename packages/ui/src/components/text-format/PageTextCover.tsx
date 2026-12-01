import type { ComponentProps, CSSProperties } from "react";
import { coverTransform } from "./cover-transform";

interface PageTextCoverProps extends Pick<
  ComponentProps<"div">,
  "children" | "onKeyDownCapture" | "onPointerDownCapture" | "onClickCapture" | "style"
> {
  background: string;
  width: number;
  height: number;
  /** Factor the content is laid out larger by and painted smaller by, so on-screen size is unchanged. */
  inflate?: number;
  /** Page rotation in degrees, applied around the centre of the line box. */
  rotation?: number;
}

/** Outline width in CSS pixels. */
const OUTLINE_PX = 2;
/** Outline offset in CSS pixels, matching the `outline-offset-1` class. */
const OUTLINE_OFFSET_PX = 1;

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
  const placed = coverTransform(width, height, inflate, rotation);
  const inflated: CSSProperties = placed
    ? {
        transform: placed.transform,
        transformOrigin: placed.origin,
        outlineWidth: OUTLINE_PX * inflate,
        outlineOffset: inflate === 1 ? undefined : OUTLINE_OFFSET_PX * inflate,
      }
    : {};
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
