import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { EditorFixture } from "../../../stories/fixtures";
import { useAnnotationUi } from "../../state/annotation-store";
import { PhoneTools } from "./PhoneTools";

const meta = {
  title: "Shell/PhoneTools",
  component: PhoneTools,
  /** @returns Cleanup restoring the tool selection after the story. */
  beforeEach: () => {
    const previous = useAnnotationUi.getState();
    useAnnotationUi.getState().setTool("select");
    return () => useAnnotationUi.setState(previous);
  },
} satisfies Meta<typeof PhoneTools>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  globals: { theme: "light", viewport: { value: "phone" } },
  /** @returns The tool dock in a positioned editor. */
  render: () => (
    <EditorFixture sample="text" path="/">
      <div className="relative h-dvh">
        <PhoneTools />
      </div>
    </EditorFixture>
  ),
  /** @param context The dock and its interactions. @returns After verifying the two-tap markup interaction. */
  play: async ({ canvas, userEvent }) => {
    const markup = await canvas.findByRole("button", { name: /^Markup/ });
    await userEvent.click(markup);
    await expect(markup).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.queryByRole("dialog")).toBeNull();
    await userEvent.click(markup);
    await canvas.findByRole("dialog", { name: /style$/ });
    await userEvent.keyboard("{Escape}");
    await expect(canvas.queryByRole("dialog")).toBeNull();
    await expect(markup).toHaveFocus();
  },
};

export const Dark: Story = { ...Default, globals: { theme: "dark", viewport: { value: "phone" } } };
