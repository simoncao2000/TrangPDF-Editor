import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor, within } from "storybook/test";
import { EditorFixture } from "../../../stories/fixtures";
import { seedSignatures } from "../../../stories/signature-placement";
import { SignaturePadDialog } from "../signatures/SignaturePadDialog";
import { PhoneTools } from "./PhoneTools";
import { ToolOptionsPopover } from "./ToolOptionsPopover";

const meta = {
  title: "Shell/ToolOptionsPopover",
  component: ToolOptionsPopover,
  beforeEach: seedSignatures,
  args: { anchorId: "sign", label: "Sign options", children: null, onDismiss: fn() },
} satisfies Meta<typeof ToolOptionsPopover>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Sign: Story = {
  globals: { theme: "light", viewport: { value: "phone" } },
  /** @returns The dock with a saved signature and the signature pad flow. */
  render: () => (
    <EditorFixture sample="text" path="/">
      <div className="relative h-dvh">
        <PhoneTools />
      </div>
      <SignaturePadDialog />
    </EditorFixture>
  ),
  /** @param context The dock and signature controls. @returns After opening and closing the signature pad. */
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /^Sign/ }));
    const options = await canvas.findByRole("dialog", { name: "Sign options" });
    const signature = within(options).getByRole("button", { name: /^Use (this )?signature/ });
    await waitFor(() => expect(signature).toBeVisible());
    await userEvent.click(within(options).getByRole("button", { name: "New signature" }));
    const pad = await canvas.findByRole("dialog", { name: "Add your signature" });
    await userEvent.click(within(pad).getByRole("button", { name: "Cancel" }));
    await expect(within(options).getByRole("button", { name: "New signature" })).toBeVisible();
  },
};

export const SignDark: Story = { ...Sign, globals: { theme: "dark", viewport: { value: "phone" } } };
