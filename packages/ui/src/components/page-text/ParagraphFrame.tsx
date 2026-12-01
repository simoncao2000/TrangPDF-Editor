import { pdfRectToScreen, type PageFrame, type PageTextParagraph } from "@pdf-editor/core";
import type { ComponentProps } from "react";
import { TEXT_FRAME_CLASS, TEXT_FRAME_DASH } from "../text-format/frame-edge";

/** Space between page text and its outline in Edit text mode, in CSS pixels. */
export const OUTLINE_GAP = 2;
/** Longest text in a frame's accessible name. */
const LABEL_LENGTH = 60;

interface ParagraphFrameProps extends Omit<
  ComponentProps<"rect">,
  "x" | "y" | "width" | "height" | "aria-label" | "role" | "tabIndex"
> {
  readonly paragraph: PageTextParagraph;
  /** The paragraph's text, lines joined by a space. */
  readonly text: string;
  readonly frame: PageFrame;
  /** Hides the frame while one of its lines is being edited or dragged. */
  readonly hidden?: boolean;
  /** Whether the whole paragraph is selected for formatting. */
  readonly selected?: boolean;
}

/**
 * The dashed outline around one paragraph in Edit text mode.
 * @param props The paragraph, its text, the page frame and the pointer and key handlers.
 * @returns A focusable SVG rectangle.
 */
export function ParagraphFrame({
  paragraph,
  text,
  frame,
  hidden,
  selected,
  className,
  ...handlers
}: ParagraphFrameProps) {
  const box = pdfRectToScreen(paragraph.bounds, frame);
  return (
    <rect
      data-annotation=""
      data-paragraph={paragraph.id}
      data-selected={selected ? "" : undefined}
      role="button"
      aria-pressed={selected ?? false}
      tabIndex={0}
      aria-label={`Edit text: ${text.slice(0, LABEL_LENGTH)}`}
      aria-description="Click to change a line, click the border to select the paragraph, drag or use the arrow keys to move"
      x={box.left - OUTLINE_GAP}
      y={box.top - OUTLINE_GAP}
      width={box.width + 2 * OUTLINE_GAP}
      height={box.height + 2 * OUTLINE_GAP}
      rx={2}
      pointerEvents="visible"
      className={[
        "cursor-text touch-none stroke-paper-focus/35 transition-[fill,stroke] duration-(--duration-press)",
        "outline-none hover:fill-paper-focus/8 hover:stroke-paper-focus focus-visible:stroke-paper-focus",
        "active:cursor-grabbing",
        TEXT_FRAME_CLASS,
        selected ? "fill-paper-focus/8 stroke-paper-focus" : "",
        hidden ? "invisible" : "",
        className ?? "",
      ].join(" ")}
      strokeWidth={1}
      strokeDasharray={TEXT_FRAME_DASH}
      {...handlers}
    />
  );
}
