import type { Meta, StoryObj } from "@storybook/react-vite";
import { TOOL_INFO } from "../../editor/tool-catalog";
import { expect, fn } from "storybook/test";
import { PhoneToolMenu } from "./PhoneToolMenu";

const meta = {
  title: "Shell/PhoneToolMenu",
  component: PhoneToolMenu,
  decorators: [
    /** @param Story The anchored menu. @returns A bottom anchor with space for the rising rows. */
    (Story) => (
      <div className="absolute right-4 bottom-12">
        <button type="button" id="story-menu-key" className="size-11 rounded-md bg-action text-on-action">
          +
        </button>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PhoneToolMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    label: "More tools",
    anchorId: "story-menu-key",
    alignEnd: true,
    rows: [
      { id: "sign", label: TOOL_INFO.sign.label, icon: TOOL_INFO.sign.icon, checked: false },
      { id: "image", label: TOOL_INFO.image.label, icon: TOOL_INFO.image.icon, checked: true },
    ],
    onDismiss: fn(),
    onPick: fn(),
  },
};

export const WithOptions: Story = {
  args: {
    ...Default.args,
    options: <button type="button">Tool settings</button>,
  },
  /** @param context The menu and keyboard interactions. @returns After moving to the first row. */
  play: async ({ canvas, userEvent }) => {
    const menu = canvas.getByRole("menu", { name: "More tools" });
    await userEvent.keyboard("{ArrowDown}");
    await expect(canvas.getByRole("menuitemradio", { name: "Image" })).toHaveFocus();
    await expect(menu.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
  },
};

export const NarrowOptions: Story = {
  ...WithOptions,
  globals: { theme: "light", viewport: { value: "narrowPhone" } },
};
