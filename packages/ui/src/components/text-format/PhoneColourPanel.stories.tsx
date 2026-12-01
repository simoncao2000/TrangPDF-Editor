import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { PhoneColourPanel } from "./PhoneColourPanel";

const meta = { title: "Text Formatting/PhoneColourPanel", component: PhoneColourPanel } satisfies Meta<
  typeof PhoneColourPanel
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Light: Story = {
  globals: { theme: "light", viewport: { value: "phone" } },
  args: { color: "#295d77", pageColors: ["#f4d97e", "#a8dcc4"], onChange: fn() },
  /** @param args The panel props. @returns The panel at an example keyboard height. */
  render: (args) => (
    <div className="h-80 bg-raised">
      <PhoneColourPanel {...args} />
    </div>
  ),
};

export const Dark: Story = { ...Light, globals: { theme: "dark", viewport: { value: "phone" } } };
