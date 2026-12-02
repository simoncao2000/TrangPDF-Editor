import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { EditorFixture } from "../../../../stories/fixtures";
import { PhoneTopBar } from "./PhoneTopBar";

const meta = { title: "Shell/Phone/PhoneTopBar", component: PhoneTopBar } satisfies Meta<typeof PhoneTopBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  /** @param args The component props. @returns The component in the routed editor. */
  render: (args) => (
    <EditorFixture sample="text" path="/">
      <PhoneTopBar {...args} />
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
  },
};

export const FilesAfterDocumentMenu: Story = {
  ...PhoneLight,
  /** @param context The header and interactions. @returns After switching from the menu to the file panel. */
  play: async ({ canvas, userEvent }) => {
    const key = await canvas.findByRole("button", { name: "Document menu" });
    await userEvent.click(key);
    const files = canvas.getByRole("button", { name: /Switch file/ });
    await userEvent.click(files);
    await expect(key).toHaveAttribute("aria-expanded", "false");
    await expect(files).toHaveAttribute("aria-expanded", "true");
  },
};
