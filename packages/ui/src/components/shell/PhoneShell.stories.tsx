import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { EditorFixture } from "../../../stories/fixtures";
import { PhoneShell } from "./PhoneShell";

const meta = { title: "Shell/PhoneShell", component: PhoneShell } satisfies Meta<typeof PhoneShell>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  /** @returns The component in the routed editor. */
  render: () => (
    <EditorFixture sample="form" path="/">
      <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)]">
        <PhoneShell />
      </div>
    </EditorFixture>
  ),
};

export const PhoneLight: Story = {
  ...Default,
  globals: { theme: "light", viewport: { value: "phone" } },
};

export const PhoneDark: Story = {
  ...PhoneLight,
  globals: { theme: "dark", viewport: { value: "phone" } },
};

export const DocumentMenuOpen: Story = {
  ...PhoneLight,
  /** @param context The editor canvas and interactions. @returns After opening the document card. */
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Document menu" }));
    await expect(canvas.getByRole("menu", { name: "Document menu" })).toBeVisible();
    await expect(canvas.queryByRole("menuitem", { name: "Close file" })).toBeInTheDocument();
  },
};
