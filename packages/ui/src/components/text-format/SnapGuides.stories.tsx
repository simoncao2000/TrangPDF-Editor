import type { Meta, StoryObj } from "@storybook/react-vite";
import { SnapGuides } from "./SnapGuides";

const meta = {
  title: "Text Formatting/SnapGuides",
  component: SnapGuides,
  decorators: [
    (Story) => (
      <div className="relative h-80 w-60 border border-paper-line bg-paper">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SnapGuides>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Both: Story = { args: { guides: { x: 90, y: 120 } } };
export const DragInProgress: Story = {
  args: { guides: { x: 120 } },
  render: (args) => (
    <>
      <SnapGuides {...args} />
      <p className="absolute top-24 left-[120px] border border-dashed border-paper-focus px-1 text-xs text-paper-ink">
        Dragged text
      </p>
    </>
  ),
};
