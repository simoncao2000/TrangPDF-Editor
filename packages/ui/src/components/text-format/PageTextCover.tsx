import type { ComponentProps } from "react";
import { coverTransform } from "./cover-transform";

interface PageTextCoverProps extends Pick<
  ComponentProps<"div">,
  "children" | "onKeyDownCapture" | "onPointerDownCapture" | "style"
> {
  background: string;
  width: number;
  height: number;
  /** Factor the content is laid out larger by and painted smaller by, so on-screen size is unchanged. */
  inflate?: number;
  /** Page rotation in degrees, applied around the centre of the line box. */
  rotation?: number;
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
  const placed = coverTransform(width, height, inflate, rotation);
  return (
    <div
      {...content}
      data-inflate={inflate === 1 ? undefined : inflate}
      className="absolute grid w-max items-center"
      style={{
        ...style,
        transform: placed?.transform,
        transformOrigin: placed?.origin,
        backgroundColor: background,
        minWidth: width * inflate,
        minHeight: height * inflate,
      }}
    />
  );
}
