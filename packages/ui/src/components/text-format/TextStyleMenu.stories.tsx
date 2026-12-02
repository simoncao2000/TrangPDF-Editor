import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";
import { expect, fn } from "storybook/test";
import { TextStyleMenu } from "./TextStyleMenu";
import { textStyle } from "../../../stories/sample-data";

/** @param props Whether to use the floating desktop layout. @returns The colour picker and its trigger. */
function Example({ wide = true }: { readonly wide?: boolean }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" ref={trigger} onClick={/** @returns Nothing. */ () => setOpen(!open)}>
        Text colour
      </button>
      {open && (
        <TextStyleMenu
          blockText=""
          hasDraft={false}
          pageId=""
          selectionText=""
          panel="colour"
          style={textStyle}
          pageColors={["#f4d97e"]}
          wide={wide}
          trigger={trigger}
          closing={false}
          onChange={fn()}
          onDismiss={/** @returns Nothing. */ () => setOpen(false)}
        />
      )}
    </>
  );
}
const meta = { title: "Text Formatting/TextStyleMenu", component: Example } satisfies Meta<typeof Example>;
export default meta;
export const Default: StoryObj<typeof meta> = {};

export const NarrowColourSheet: StoryObj<typeof meta> = {
  args: { wide: false },
  globals: { theme: "light", viewport: { value: "narrowPhone" } },
  /** @param context The story and interactions. @returns After opening the colour sheet. */
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Text colour" }));
    await expect(canvasElement.ownerDocument.querySelector("dialog")).toBeVisible();
  },
};
