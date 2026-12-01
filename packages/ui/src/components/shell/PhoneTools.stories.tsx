import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { EditorFixture, PageFixture } from "../../../stories/fixtures";
import { mark } from "../../../stories/sample-data";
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

    const draw = canvas.getByRole("button", { name: /^Draw/ });
    await userEvent.click(draw);
    await userEvent.click(draw);
    const drawing = canvas.getByRole("dialog", { name: "Draw style" });
    await expect(within(drawing).getByRole("slider", { name: "Line width" })).toBeVisible();
    await userEvent.keyboard("{Escape}");

    const note = canvas.getByRole("button", { name: /^Note/ });
    await userEvent.click(note);
    await userEvent.click(note);
    await expect(within(canvas.getByRole("dialog", { name: "Note style" })).getByRole("radiogroup")).toBeVisible();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(canvas.getByRole("button", { name: "More tools" }));
    await userEvent.click(canvas.getByRole("menuitemradio", { name: "Shapes" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Shapes:/ }));
    const shapes = canvas.getByRole("dialog", { name: /style$/ });
    await userEvent.selectOptions(within(shapes).getByRole("combobox", { name: "Shape tool" }), "circle");
    await userEvent.click(canvas.getByRole("button", { name: /^Shapes: Ellipse/ }));
    await expect(canvas.getByRole("dialog", { name: "Ellipse style" })).toBeVisible();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(canvas.getByRole("button", { name: "More tools" }));
    await userEvent.click(canvas.getByRole("menuitemradio", { name: "Image" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Image/ }));
    const image = canvas.getByRole("dialog", { name: "Image options" });
    await expect(within(image).getByRole("button", { name: "Choose image…" })).toBeVisible();
    await expect(within(image).getByRole("checkbox", { name: "Keep proportions when resizing" })).toBeVisible();
  },
};

export const Dark: Story = { ...Default, globals: { theme: "dark", viewport: { value: "phone" } } };

export const SelectedAnnotation: Story = {
  globals: { theme: "light", viewport: { value: "phone" } },
  /** @returns The dock with a selectable highlight from the fixture document. */
  render: () => (
    <EditorFixture sample="highlighted" path="/">
      <div className="relative h-dvh">
        <PageFixture>
          {({ page }) => (
            <button
              type="button"
              className="min-h-11"
              onClick={() => useAnnotationUi.getState().select({ pageId: page.id, id: mark.id })}
            >
              Select highlight
            </button>
          )}
        </PageFixture>
        <PhoneTools />
      </div>
    </EditorFixture>
  ),
  /** @param context The dock and its interactions. @returns After opening the selected highlight's properties. */
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Select highlight" }));
    await userEvent.click(
      within(canvas.getByRole("toolbar", { name: "Tools" })).getByRole("button", { name: /^Select/ }),
    );
    const sheet = await canvas.findByRole("dialog", { name: "Properties" });
    await expect(await within(sheet).findByRole("heading", { name: "Highlight" })).toBeVisible();
    await expect(within(sheet).getByRole("slider", { name: "Opacity" })).toBeVisible();
  },
};

export const SelectedAnnotationDark: Story = {
  ...SelectedAnnotation,
  globals: { theme: "dark", viewport: { value: "phone" } },
};
