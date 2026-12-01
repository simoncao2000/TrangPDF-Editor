import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import { EditorFixture, PageFixture, TextObjectFixture } from "../../../stories/fixtures";
import { PageTextEditor } from "./PageTextEditor";

const meta = { title: "Page Text/PageTextEditor" } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  /** @returns The component on a sample PDF page. */
  render: () => (
    <EditorFixture sample="text">
      <PageFixture>
        {/** @param page The sample page geometry. @returns The component on the page. */}
        {({ page, frame }) => (
          <TextObjectFixture pageId={page.id}>
            {(object) => (
              <PageTextEditor pageId={page.id} revision={page.revision} frame={frame} object={object} onDone={fn()} />
            )}
          </TextObjectFixture>
        )}
      </PageFixture>
    </EditorFixture>
  ),
};

export const PhoneLight: Story = {
  ...Default,
  /** @param context The story interactions. @returns After checking the phone panel handoff. */
  play: async ({ canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    const strip = await body.findByRole("toolbar", { name: "Text formatting" });
    const controls = within(strip);
    const font = controls.getByRole("button", { name: /^Font:/ });
    for (const button of controls.getAllByRole("button")) {
      const { width, height } = button.getBoundingClientRect();
      await expect(width).toBeGreaterThanOrEqual(44);
      await expect(height).toBeGreaterThanOrEqual(44);
    }
    await userEvent.click(font);
    const panel = await body.findByRole("dialog", { name: /^Font$/ });
    await userEvent.click(within(panel).getByRole("button", { name: "Underline" }));
    await expect(within(panel).getByRole("button", { name: "Underline" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(controls.getByRole("button", { name: "Done" }));
    await expect(body.queryByRole("dialog", { name: /^Font$/ })).toBeNull();
    await expect(body.getByRole("textbox", { name: "Page text" })).toHaveFocus();
  },
  globals: { theme: "light", viewport: { value: "phone" } },
};

export const PhoneDark: Story = {
  ...PhoneLight,
  globals: { theme: "dark", viewport: { value: "phone" } },
};
