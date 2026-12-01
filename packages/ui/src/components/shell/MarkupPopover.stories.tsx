import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { MarkupPopover } from "./MarkupPopover";

const meta = { title: "Shell/MarkupPopover", component: MarkupPopover } satisfies Meta<typeof MarkupPopover>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Light: Story = {
  globals: { theme: "light", viewport: { value: "phone" } },
  args: { anchorId: "markup-key", tool: "highlight", onPick: fn(), onDismiss: fn() },
  /** @param args The popover props. @returns The popover above the markup key. */
  render: (args) => (
    <div className="relative mt-64 ml-20 w-fit">
      <button type="button" id={args.anchorId} className="min-h-11 rounded-md bg-pressed px-3">
        Markup
      </button>
      <MarkupPopover {...args} />
    </div>
  ),
};

export const Dark: Story = { ...Light, globals: { theme: "dark", viewport: { value: "phone" } } };
